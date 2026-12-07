#!/usr/bin/env node
// Worker do comando /cmcti no WhatsApp, via ponte (whatsmeow) já existente na VM.
// - Lê SOMENTE LEITURA o banco de mensagens da ponte e só as conversas autorizadas (CMCTI_WA_CHATS).
// - Responde mensagens que começam com "/cmcti" usando o roteador skills/cmcti-comando (menu fixo, só leitura).
// - O texto da mensagem é dado, nunca instrução. Não guarda conteúdo nem remetente: o log tem só conversa (apelido) e verbo.
// - Envia pela API da ponte (POST /api/send). Limites: só mensagens recentes, taxa máxima por conversa.
// Variáveis: CMCTI_WA_DB (caminho do messages.db), CMCTI_WA_PONTE (URL base da API), CMCTI_WA_CHATS ("apelido=jid,..."),
//            CMCTI_WA_ESTADO (arquivo de estado), CMCTI_WA_INTERVALO_S (padrão 10), CMCTI_WA_SECO=1 (não envia; só registra).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');

const raiz = path.resolve(__dirname, '..');
const DB = process.env.CMCTI_WA_DB || '/wa/messages.db';
const PONTE = (process.env.CMCTI_WA_PONTE || 'http://whatsapp-bridge:8080/api').replace(/\/$/, '');
const ESTADO = process.env.CMCTI_WA_ESTADO || '/estado/wa-cmcti.json';
const INTERVALO = Math.max(5, Number(process.env.CMCTI_WA_INTERVALO_S) || 10) * 1000;
const SECO = process.env.CMCTI_WA_SECO === '1';
const MAX_IDADE_MIN = 15; // não responde comando antigo (ex.: worker parado por horas)
const MAX_POR_MIN = 6; // por conversa

const CHATS = new Map(String(process.env.CMCTI_WA_CHATS || '').split(',').map((p) => p.trim()).filter(Boolean).map((p) => {
  const [apelido, jid] = p.includes('=') ? p.split('=') : [p, p];
  return [jid.trim(), apelido.trim()];
}));
if (!CHATS.size) { console.error('CMCTI_WA_CHATS vazio: nenhuma conversa autorizada.'); process.exit(1); }

const log = (...a) => console.log(new Date().toISOString(), ...a);
const lerEstado = () => { try { return JSON.parse(fs.readFileSync(ESTADO, 'utf8')); } catch { return {}; } };
const salvarEstado = (e) => { const t = ESTADO + '.tmp'; fs.writeFileSync(t, JSON.stringify(e)); fs.renameSync(t, ESTADO); };

function abrir() {
  return new DatabaseSync(DB, { readOnly: true });
}

function maxRowid(db) { return db.prepare('SELECT MAX(rowid) AS m FROM messages').get().m || 0; }

function novos(db, desde) {
  const marcas = [...CHATS.keys()].map(() => '?').join(',');
  return db.prepare(`SELECT rowid AS r, chat_jid AS chat, content AS texto, timestamp AS ts FROM messages
    WHERE rowid > ? AND chat_jid IN (${marcas}) AND content LIKE '/cmcti%' ORDER BY rowid LIMIT 20`).all(desde, ...CHATS.keys());
}

function responder(texto) {
  const r = spawnSync(process.execPath, [path.join(raiz, 'skills/cmcti-comando/scripts/comando.js'), texto.slice(0, 300)],
    { encoding: 'utf8', timeout: 60000, cwd: raiz });
  if (r.status !== 0 || !r.stdout.trim()) return null; // falha ou bloqueio do guardião: não envia
  return r.stdout.trim();
}

async function enviar(jid, mensagem) {
  if (SECO) return { ok: true, seco: true };
  const res = await fetch(PONTE + '/send', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ recipient: jid, message: mensagem }), signal: AbortSignal.timeout(30000) });
  const corpo = await res.json().catch(() => ({}));
  return { ok: res.ok && corpo.success !== false, status: res.status, msg: corpo.message };
}

const taxa = new Map();
function dentroDaTaxa(jid) {
  const agora = Date.now(); const l = (taxa.get(jid) || []).filter((t) => agora - t < 60000);
  if (l.length >= MAX_POR_MIN) return false; l.push(agora); taxa.set(jid, l); return true;
}

// Os arquivos messages.db* são montados um a um (para não expor a sessão do WhatsApp). Quando a ponte recria o
// -wal/-shm (reinício, checkpoint), o container continua vendo os inodes antigos e o SQLite acusa "malformed".
// Após erros seguidos, sair: o Docker reinicia o container e remonta os arquivos atuais.
const MAX_ERROS = 3;
let errosSeguidos = 0;
function falhou(msg) {
  errosSeguidos++; log(msg, `(${errosSeguidos}/${MAX_ERROS})`);
  if (errosSeguidos >= MAX_ERROS) { log('saindo para o Docker remontar o banco da ponte'); process.exit(2); }
}

async function ciclo(estado) {
  let db;
  try { db = abrir(); } catch (e) { falhou('erro ao abrir banco: ' + (e.code || e.message)); return; }
  try {
    if (estado.ultimo == null) { estado.ultimo = maxRowid(db); salvarEstado(estado); log('linha de base em', estado.ultimo); return; }
    for (const m of novos(db, estado.ultimo)) {
      estado.ultimo = m.r; salvarEstado(estado); // avança antes de enviar: nunca responde duas vezes
      const apelido = CHATS.get(m.chat);
      const idadeMin = (Date.now() - Date.parse(String(m.ts).replace(' ', 'T'))) / 60000;
      const verbo = (String(m.texto).replace(/^\/cmcti\s*/i, '').split(/\s+/)[0] || 'ajuda').toLowerCase().replace(/[^a-z0-9áéíóúãõç]/g, '').slice(0, 15);
      if (!(idadeMin < MAX_IDADE_MIN)) { log(apelido, verbo, 'ignorado (antigo)'); continue; }
      if (!/^\/cmcti\b/i.test(m.texto)) continue;
      if (!dentroDaTaxa(m.chat)) { log(apelido, verbo, 'ignorado (taxa)'); continue; }
      const resposta = responder(m.texto);
      if (!resposta) { log(apelido, verbo, 'sem resposta (roteador falhou ou guardião bloqueou)'); continue; }
      const r = await enviar(m.chat, resposta).catch((e) => ({ ok: false, msg: e.message }));
      log(apelido, verbo, r.seco ? 'seco (não enviado)' : r.ok ? 'enviado' : `falha no envio: ${r.status || ''} ${r.msg || ''}`);
    }
    errosSeguidos = 0;
  } catch (e) { falhou('erro no ciclo: ' + e.message); }
  finally { try { db.close(); } catch {} }
}

async function principal() {
  const estado = lerEstado();
  log(`worker /cmcti iniciado: ${CHATS.size} conversa(s) autorizada(s) (${[...CHATS.values()].join(', ')}), a cada ${INTERVALO / 1000}s${SECO ? ', modo seco' : ''}`);
  if (process.argv.includes('--uma-vez')) return ciclo(estado);
  for (;;) { await ciclo(estado); await new Promise((r) => setTimeout(r, INTERVALO)); }
}
principal();
