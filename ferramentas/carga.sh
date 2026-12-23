#!/usr/bin/env bash
# Mede a imagem com 100 visitantes, com o contêiner preso ao processador que o manifesto pede (o pior caso: nó disputado).
#   bash ferramentas/carga.sh [carga|pico] [imagem]     CPUS=0.1 · MEMORIA=128m · DURACAO=5m · CPUS=0 solta o processador
# Sai com o código do k6. Esta máquina não é o cluster: o número daqui é o portão antes do staging, não substitui a medida de lá.
set -uo pipefail
tipo=${1:-carga}; imagem=${2:-truss-landing:gate}; CPUS=${CPUS:-0.1}; MEMORIA=${MEMORIA:-128m}
aqui=$(cd "$(dirname "$0")" && pwd -W 2>/dev/null || pwd); id="carga-$$"; tmp=$(mktemp -d)
PATH="$PATH:/c/Program Files/Docker/Docker/resources/bin"
d() { MSYS_NO_PATHCONV=1 docker "$@"; }
trap 'kill ${amostra:-} 2>/dev/null; d rm -f "$id" >/dev/null 2>&1; d network rm "$id" >/dev/null 2>&1; rm -rf "$tmp"' EXIT
# tira os arquivos da imagem do cache da máquina: senão o contêiner não paga o próprio cache e a memória sai subestimada
d run -d --name "$id" --entrypoint sleep "$imagem" 300 >/dev/null || exit 2
d run --rm --pid "container:$id" --cap-add SYS_PTRACE debian:stable-slim sh -c \
  'cd /proc/1/root; find srv app usr/local/bin usr/sbin usr/lib lib -type f -exec dd if={} iflag=nocache count=0 status=none \;'
d rm -f "$id" >/dev/null
d network create "$id" >/dev/null
limite=(--memory "$MEMORIA" --memory-swap "$MEMORIA"); [ "$CPUS" = 0 ] || limite+=(--cpus "$CPUS")   # sem swap, como no cluster
d run -d --name "$id" --network "$id" --network-alias alvo "${limite[@]}" --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges \
  -e MAILERSEND_API_KEY=carga -e CONTATO_EMAIL=carga@exemplo.invalid -e CONTATO_REMETENTE=carga@exemplo.invalid -e MAILERSEND_URL=http://127.0.0.1:9/ "$imagem" >/dev/null || exit 2
# só começa com o Node ouvindo, no ritmo da startupProbe do manifesto: consultar mais vezes gasta o processador da partida
t=$(date +%s); until d exec "$id" nc -z 127.0.0.1 8765 2>/dev/null; do [ $(($(date +%s) - t)) -lt 180 ] || { echo "o Node não subiu em 3 min"; exit 2; }; sleep 10; done
echo "pronto em $(($(date +%s) - t)) s · processador $CPUS · memória $MEMORIA"
uso() { d exec "$id" grep usage_usec /sys/fs/cgroup/cpu.stat | tr -dc 0-9; }; u0=$(uso); s0=$(date +%s)
( while sleep 5; do d stats --no-stream --format '{{.MemUsage}} {{.CPUPerc}}' "$id"; done > "$tmp/a" 2>/dev/null ) & amostra=$!
d run --rm --network "$id" -v "$aqui:/c:ro" -e BASE=http://alvo:8080 -e TIPO="$tipo" -e VISITANTES="${VISITANTES:-100}" -e DURACAO="${DURACAO:-5m}" grafana/k6:latest run --quiet /c/carga.js > "$tmp/k6" 2>&1; rc=$?
echo "processador médio durante a carga: $(( ($(uso) - u0) / ($(date +%s) - s0) / 1000 )) m"
grep -E '✓|✗|http_reqs|iterations|visita_ms|formulario_ms|http_req_failed|p\(95\)|level=error' "$tmp/k6" | sort -u | head -40
awk '{m=$1; sub(/MiB/,"",m); c=$4; sub(/%/,"",c); if(m+0>M)M=m+0; if(c+0>C)C=c+0; n++} END{printf "memória em uso, máximo %.1f MiB · processador na amostra mais alta %.0f m (%d amostras)\n",M,C*10,n}' "$tmp/a"
d exec "$id" sh -c 'cat /sys/fs/cgroup/memory.events | grep -E "^(max|oom_kill)"; grep -E "^(anon|file) " /sys/fs/cgroup/memory.stat; nc -z 127.0.0.1 8765 && echo "formulário no ar"' | tr '\n' ' '; echo
[ $rc = 0 ] && echo "$tipo: passou" || echo "$tipo: REPROVOU ($rc)"; exit $rc
