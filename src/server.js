#!/usr/bin/env node
// Ponto de entrada do servidor HTTP.
'use strict';
const http = require('node:http');
const { criarApp } = require('./app');

const app = criarApp();
const servidor = http.createServer((req, res) => app.tratar(req, res));
servidor.headersTimeout = 15000;
servidor.requestTimeout = 30000;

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
