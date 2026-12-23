#!/usr/bin/env bash
# Segredo no histórico inteiro, falha conhecida nas dependências e na imagem. Precisa de Docker e de Node.
#   bash ferramentas/varredura.sh [imagem]      sem argumento, a truss-landing:gate que o portão montou
set -uo pipefail
cd "$(git rev-parse --show-toplevel)"; aqui=$(pwd -W 2>/dev/null || pwd)
PATH="$PATH:/c/Program Files/Docker/Docker/resources/bin"
d() { MSYS_NO_PATHCONV=1 docker "$@"; }
rc=0
echo "gitleaks: todos os commits de todos os ramos ($(git rev-list --all --count))"
d run --rm -v "$aqui:/repo:ro" zricethezav/gitleaks:latest git /repo --log-opts=--all --redact --no-banner || rc=1
echo "npm audit: dependências do package-lock.json"
npm audit --audit-level=high || rc=1
echo "trivy: imagem, críticas e altas com correção"
d run --rm -v /var/run/docker.sock:/var/run/docker.sock -v trivy-cache:/root/.cache aquasec/trivy:latest image --quiet \
  --scanners vuln,secret --severity CRITICAL,HIGH --ignore-unfixed --exit-code 1 "${1:-truss-landing:gate}" || rc=1
[ $rc = 0 ] && echo "varredura: nada encontrado" || echo "varredura: REPROVADA"
exit $rc
