# Plataforma aberta CMCTI Campinas — imagem mínima, sem dependências de terceiros além do Node.js.
FROM node:25-alpine
ENV NODE_ENV=production CMCTI_DADOS_DIR=/dados CMCTI_PORTA=8700
WORKDIR /app
RUN addgroup -S -g 10001 cmcti && adduser -S -u 10001 -G cmcti cmcti && apk upgrade --no-cache && apk add --no-cache poppler-utils && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx /opt/yarn* /usr/local/bin/yarn*
COPY package.json ./
COPY src ./src
COPY public ./public
COPY data ./data
COPY acervo ./acervo
COPY docs/lgpd ./docs/lgpd
COPY skills ./skills
COPY scripts ./scripts
RUN mkdir -p /dados && chown cmcti:cmcti /dados
USER cmcti
EXPOSE 8700
VOLUME ["/dados"]
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD node -e "fetch('http://127.0.0.1:8700/saude').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "src/server.js"]
