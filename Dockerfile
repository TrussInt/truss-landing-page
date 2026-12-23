# Imagem da landing: o Vite monta a página, o nginx entrega os arquivos e o Node atende /api/ e, ao subir, põe os contatos na página.
# O que entra aqui está no .dockerignore. O portão (ferramentas/gate.sh) monta e testa esta imagem.
FROM node:24-alpine AS montagem
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html vite.config.js ./
COPY src ./src
COPY assets ./assets
# cópias já comprimidas, que o nginx entrega com gzip_static
RUN npm run build && find dist -type f \( -name '*.js' -o -name '*.css' -o -name '*.html' \) -exec gzip -k -9 {} +

FROM node:24-alpine
# pega as correções do Alpine e tira npm, yarn e corepack: a página não usa e eles trazem falha conhecida
RUN apk upgrade --no-cache && apk add --no-cache nginx nginx-mod-http-headers-more \
  && rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-*
COPY nginx.conf /etc/nginx/nginx.conf
COPY servidor.mjs /app/servidor.mjs
COPY --from=montagem /app/dist /srv/landing
COPY deploy/erro.html /srv/erro/erro.html
# o commit de que a imagem saiu: docker build --build-arg REVISAO=$(git rev-parse HEAD) .
ARG REVISAO=desconhecida
LABEL org.opencontainers.image.revision=$REVISAO
# sem root e sem escrever fora de /tmp
USER 1002:1002
ENV PAGINA=/srv/landing/index.html PAGINA_PRONTA=/tmp/index.html
EXPOSE 8080
# shortcut: se o Node cair, o nginx segue de pé; no cluster, a sonda de vida olha a porta 8765 e reinicia o contêiner.
# heap de 16 MiB e coleta a cada minuto (servidor.mjs): sem isso o V8 mede pela memória da máquina, não pelo limite
CMD ["sh", "-c", "node --expose-gc --max-old-space-size=16 /app/servidor.mjs & exec nginx -e stderr -g 'daemon off;'"]
