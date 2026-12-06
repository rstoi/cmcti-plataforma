#!/usr/bin/env node
// Lista chamados e pedidos de titulares em aberto com idade/prazo (lê o banco; não mostra dados pessoais).
'use strict';
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const arq = process.argv[2] || process.env.CMCTI_BANCO || path.resolve(__dirname, '../../../var/cmcti.db');
const db = new DatabaseSync(arq, { readOnly: true });
const agora = Date.now();
const dias = (iso) => Math.floor((agora - new Date(iso).getTime()) / 864e5);
const ch = db.prepare("SELECT protocolo, categoria, estado, criado FROM chamados WHERE estado != 'resolvido' ORDER BY criado").all();
const ti = db.prepare('SELECT protocolo, direito, estado, criado, prazo FROM solicitacoes_titular WHERE concluido IS NULL ORDER BY prazo').all();
console.log(`Chamados em aberto: ${ch.length}`);
for (const c of ch) console.log(`  ${c.protocolo}  ${c.categoria.padEnd(10)} ${c.estado.padEnd(13)} ${dias(c.criado)} dia(s)`);
console.log(`Pedidos de titulares em aberto: ${ti.length}`);
let vencidos = 0;
for (const t of ti) { const v = new Date(t.prazo).getTime() < agora; vencidos += v; console.log(`  ${t.protocolo}  ${t.direito.padEnd(15)} prazo ${t.prazo.slice(0, 10)}${v ? '  VENCIDO' : ''}`); }
process.exitCode = vencidos ? 1 : 0;
