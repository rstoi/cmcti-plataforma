#!/usr/bin/env node
// Incorpora o JSON exportado de /admin/exportar-contribuicoes.json em data/*.json (validando).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.resolve(__dirname, '../../..');
const { validar } = require(path.join(raiz, 'src/lib/esquemas'));
const lgpd = require(path.join(raiz, 'src/lib/lgpd'));
const arq = process.argv[2];
if (!arq) { console.error('uso: incorporar.js contribuicoes-aprovadas.json'); process.exit(2); }
const entrada = JSON.parse(fs.readFileSync(arq, 'utf8'));
let n = 0;
for (const [col, itens] of Object.entries(entrada)) {
  const alvo = path.join(raiz, 'data', `${col}.json`);
  const atual = JSON.parse(fs.readFileSync(alvo, 'utf8'));
  for (const it of itens) {
    const erros = validar(col, it);
    const v = lgpd.verificarObjeto(it, ['id', 'url', 'site']);
    if (erros.length || !v.ok) { console.error(`✗ ${col}/${it.id}: ${[...erros, ...(v.ok ? [] : [lgpd.explicar(v.problemas)])].join('; ')}`); process.exitCode = 1; continue; }
    const i = atual.findIndex((x) => x.id === it.id);
    if (i >= 0) atual[i] = it; else atual.push(it);
    n++;
  }
  fs.writeFileSync(alvo, '[\n' + atual.map((x) => '  ' + JSON.stringify(x)).join(',\n') + '\n]\n');
}
console.log(`✓ ${n} registro(s) incorporado(s). Rode "npm run verificar".`);
