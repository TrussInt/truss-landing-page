#!/usr/bin/env bash
# Portão: testa o COMMIT (git archive), nunca a pasta de trabalho. Precisa de Docker e de Node.
#   bash ferramentas/gate.sh [commit]        sem argumento, o HEAD
# Roda nesta máquina e não registra nada no GitHub: aprovado aqui é "passou no local", não "CI verde".
set -euo pipefail
raiz=$(git rev-parse --show-toplevel); cd "$raiz"
sha=$(git rev-parse --verify "${1:-HEAD}^{commit}")
falha() { echo "gate: REPROVADO: $*" >&2; exit 1; }
PATH="$PATH:/c/Program Files/Docker/Docker/resources/bin"
d() { MSYS_NO_PATHCONV=1 docker "$@"; }      # no Git Bash, não deixa /tmp e /srv virarem pasta do Windows
d version >/dev/null 2>&1 || falha "o Docker não respondeu"
tmp=$(mktemp -d); nome="gate-truss-${sha:0:8}"
trap 'cd "$raiz"; d rm -f "$nome" >/dev/null 2>&1 || true; rm -rf "$tmp"' EXIT
git -c core.autocrlf=false archive "$sha" | tar -x -C "$tmp"; cd "$tmp"

echo "gate ${sha:0:8}: 1/3 montagem"
d build -q --build-arg REVISAO="$sha" -t truss-landing:gate . >/dev/null || falha "a imagem não montou"
d run --rm --entrypoint nginx truss-landing:gate -t -q -e stderr || falha "o nginx.conf não passou no teste do próprio nginx"

echo "gate ${sha:0:8}: 2/3 servidor e imagem"
node servidor.teste.mjs
sobra=$(d run --rm --entrypoint sh truss-landing:gate -c '[ "$(id -u)" != 0 ] || echo roda-como-root
  cd /srv/landing; ls -A | grep -vxE "assets|index\.html(\.gz)?"; find . -mindepth 1 \( -name ".*" -o -name "*.map" \); ls -A /app | grep -vx servidor.mjs; true')
[ -z "$sobra" ] || falha "a imagem tem o que não devia: $sobra"

echo "gate ${sha:0:8}: 3/3 no ar, como no cluster"
# 1 vCPU e o limite de memória do deploy/landing.yaml, sem swap, disco só de leitura e sem privilégio.
# O MailerSend aponta para uma porta fechada do próprio contêiner: nenhum e-mail sai daqui
d run -d --name "$nome" --memory 128m --memory-swap 128m --cpus 1 --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges \
  -e MAILERSEND_API_KEY=gate -e CONTATO_EMAIL=gate@exemplo.invalid -e CONTATO_REMETENTE=gate@exemplo.invalid -e SITE_EMAIL=gate@exemplo.invalid \
  -e SITE_TELEFONE='+55 (11) 3000-0000' -e SITE_LINKEDIN=@gate -e SITE_FACEBOOK='nome com espaço' \
  -e MAILERSEND_URL=http://127.0.0.1:9/ -p 127.0.0.1::8080 truss-landing:gate >/dev/null
node ferramentas/gate-http.mjs "http://$(d port "$nome" 8080/tcp | head -1 | tr -d '\r')"
[ "$(d inspect --type container -f '{{.State.OOMKilled}} {{.State.Running}}' "$nome" | tr -d '\r')" = "false true" ] || falha "o contêiner caiu ou passou do limite de memória"
echo "gate ${sha:0:8}: aprovado (local)"
