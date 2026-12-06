#!/usr/bin/env node
// Backup consistente do SQLite (API de backup online) para CMCTI_BACKUP_DIR, com rotação.
// Uso: node scripts/backup.js [destino]
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync, backup } = require('node:sqlite');
const origem = process.env.CMCTI_BANCO || path.join(process.env.CMCTI_DADOS_DIR || path.join(__dirname, '..', 'var'), 'cmcti.db');
const destinoDir = process.argv[2] || process.env.CMCTI_BACKUP_DIR || path.join(path.dirname(origem), 'backups');
const manter = Number(process.env.CMCTI_BACKUP_MANTER || 14);
(async () => {
  fs.mkdirSync(destinoDir, { recursive: true });
  const nome = `cmcti-${new Date().toISOString().replace(/[:.]/g, '-')}.db`;
  const db = new DatabaseSync(origem, { readOnly: true });
  await backup(db, path.join(destinoDir, nome));
  db.close();
  const todos = fs.readdirSync(destinoDir).filter((f) => /^cmcti-.*\.db$/.test(f)).sort();
  for (const f of todos.slice(0, Math.max(0, todos.length - manter))) fs.unlinkSync(path.join(destinoDir, f));
  console.log(JSON.stringify({ backup: path.join(destinoDir, nome), mantidos: Math.min(todos.length, manter) }));
})().catch((e) => { console.error('backup falhou:', e.message); process.exit(1); });
