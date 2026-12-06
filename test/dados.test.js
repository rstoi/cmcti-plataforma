'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const raiz = path.join(__dirname, '..');
const node = (args) => execFileSync(process.execPath, args, { cwd: raiz, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

test('dados abertos válidos, sem dados pessoais e com referências íntegras', () => {
  assert.match(node(['scripts/verificar-dados.js']), /dados OK/);
});

test('acervo íntegro (catálogo, SHA-256, metadados e texto sem dados pessoais)', () => {
  assert.match(node(['scripts/acervo.js', 'verificar']), /acervo OK/);
});

test('esquemas JSON gerados estão atualizados', () => {
  const { COLECOES, paraJsonSchema } = require('../src/lib/esquemas');
  for (const c of COLECOES) {
    const arq = JSON.parse(fs.readFileSync(path.join(raiz, 'data/schemas', `${c}.schema.json`), 'utf8'));
    assert.deepEqual(arq, paraJsonSchema(c), `rode npm run esquemas (${c})`);
  }
});

test('cada documento não publicado tem motivo e cada link é https', () => {
  const docs = JSON.parse(fs.readFileSync(path.join(raiz, 'data/documentos.json'), 'utf8'));
  for (const d of docs) {
    if (d.situacao !== 'publicado') assert.ok(d.motivo || d.situacao === 'somente_link', d.id);
    if (d.url) assert.match(d.url, /^https:\/\//, d.id);
  }
});
