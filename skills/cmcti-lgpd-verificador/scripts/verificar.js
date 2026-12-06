#!/usr/bin/env node
// Verifica textos/arquivos antes da publicação. Uso: verificar.js <arquivo|-> [...]
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const raiz = path.resolve(__dirname, '../../..');
const lgpd = require(path.join(raiz, 'src/lib/lgpd'));
const meta = require(path.join(raiz, 'src/lib/metadados'));

function texto(arq, buf) {
  const ext = path.extname(arq).toLowerCase();
  if (['.docx', '.pptx', '.xlsx'].includes(ext)) return meta.textoOoxml(buf);
  if (ext === '.pdf') { try { return execFileSync('pdftotext', ['-q', arq, '-'], { encoding: 'utf8', maxBuffer: 1 << 26 }); } catch { return null; } }
  return buf.toString('utf8');
}
let problemas = 0;
const alvos = process.argv.slice(2);
if (!alvos.length) { console.error('uso: verificar.js <arquivo|-> [...]'); process.exit(2); }
for (const a of alvos) {
  const buf = a === '-' ? fs.readFileSync(0) : fs.readFileSync(a);
  const lista = [];
  if (a !== '-' && /\.(pdf|docx|pptx|xlsx)$/i.test(a)) for (const p of meta.verificar(a, buf)) lista.push(`metadado ${p.campo}: ${p.valor}`);
  const t = texto(a, buf);
  if (t === null) lista.push('aviso: não foi possível extrair o texto do PDF (instale poppler-utils/pdftotext)');
  else {
    const r = lgpd.verificarTexto(t);
    for (const p of r.pessoais) lista.push(`dado pessoal (${p.rotulo}): ${lgpd.mascarar(p.trecho)}`);
    for (const p of r.sigilo) lista.push(`sigilo (${p.rotulo}): "${p.trecho.slice(0, 40)}"`);
  }
  const graves = lista.filter((l) => !l.startsWith('aviso'));
  problemas += graves.length;
  console.log(`${graves.length ? '✗' : '✓'} ${a}${lista.length ? '\n  - ' + lista.join('\n  - ') : ''}`);
}
process.exitCode = problemas ? 1 : 0;
