#!/usr/bin/env node
// Ponto de entrada do servidor HTTP.
'use strict';
const http = require('node:http');
const { criarApp } = require('./app');

const app = criarApp();
const servidor = http.createServer({ maxHeaderSize: 16 * 1024, requireHostHeader: true, connectionsCheckingInterval: 2000 }, (req, res) => {
  // Nenhuma requisição, por pior que seja, pode derrubar o processo.
  Promise.resolve()
    .then(() => app.tratar(req, res))
    .catch((e) => {
      console.error(JSON.stringify({ nivel: 'erro', msg: 'falha não tratada na requisição', erro: String(e && e.message).slice(0, 200) }));
      try { if (!res.headersSent) { res.statusCode = 500; res.end(); } else res.destroy(); } catch { /* conexão já encerrada */ }
    });
});
// Defesa contra conexões lentas (slowloris) e esgotamento de sockets.
servidor.headersTimeout = 10000;
servidor.requestTimeout = 20000;
servidor.keepAliveTimeout = 5000;
servidor.maxHeadersCount = 60;
servidor.maxRequestsPerSocket = 200;
servidor.maxConnections = Number(process.env.CMCTI_MAX_CONEXOES || 400);
servidor.on('clientError', (err, socket) => {
  if (!socket.writable) return socket.destroy();
  const st = err.code === 'HPE_HEADER_OVERFLOW' ? '431 Request Header Fields Too Large' : err.code === 'ERR_HTTP_REQUEST_TIMEOUT' ? '408 Request Timeout' : '400 Bad Request';
  socket.end(`HTTP/1.1 ${st}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
});
process.on('uncaughtException', (e) => {
  console.error(JSON.stringify({ nivel: 'fatal', msg: 'exceção não capturada', erro: String(e && e.message).slice(0, 200) }));
  process.exit(1); // o orquestrador (docker restart) reinicia o serviço em estado limpo
});

// Expurgo diário de dados pessoais vencidos (retenção LGPD)
const expurgo = setInterval(() => {
  try { app.repo.expurgar(); } catch (e) { console.error('expurgo falhou:', e.message); }
}, 6 * 3600 * 1000);
expurgo.unref();

servidor.listen(app.cfg.porta, process.env.CMCTI_HOST || '0.0.0.0', () => {
  console.log(JSON.stringify({
    nivel: 'info', msg: 'CMCTI plataforma aberta no ar', porta: app.cfg.porta, carga: app.resumoCarga,
    skills: app.skills.length, curadores: app.cfg.curadores.length, chave_dev: app.cfg.chaveDev,
  }));
  if (app.cfg.chaveDev) console.warn('AVISO: usando chave de dados de DESENVOLVIMENTO. Defina CMCTI_CHAVE_DADOS em produção.');
});

const encerrar = () => {
  servidor.close(() => { try { app.db.close(); } catch { /* já fechado */ } process.exit(0); });
  setTimeout(() => process.exit(0), 5000).unref();
};
process.on('SIGTERM', encerrar);
process.on('SIGINT', encerrar);
