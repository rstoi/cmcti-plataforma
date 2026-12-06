'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { csv, ics } = require('../src/lib/formatos');
const { markdown, frontmatter } = require('../src/lib/markdown');

test('CSV escapa aspas, separadores e neutraliza fórmulas', () => {
  const s = csv([{ a: 'x,"y"', b: '=HYPERLINK("mal")', c: ['p', 'q'] }]);
  assert.ok(s.startsWith('﻿a,b,c'));
  assert.match(s, /"x,""y"""/);
  assert.match(s, /'=HYPERLINK/);
  assert.match(s, /p \| q/);
});

test('iCal válido com datas UTC, dia inteiro e dobra de linhas', () => {
  const s = ics([
    { id: 'e1', titulo: 'Reunião, com vírgula; e ponto-e-vírgula', inicio: '2026-12-04T14:00-03:00', categoria: 'cmcti', descricao: 'x'.repeat(200) },
    { id: 'e2', titulo: 'CIW', inicio: '2025-06-09', fim: '2025-06-13', categoria: 'ciw' },
  ], { dominio: 'exemplo.org' });
  assert.match(s, /BEGIN:VCALENDAR\r\n/);
  assert.match(s, /DTSTART:20261204T170000Z/);
  assert.match(s, /DTSTART;VALUE=DATE:20250609/);
  assert.match(s, /DTEND;VALUE=DATE:20250614/);
  assert.match(s, /UID:e1@exemplo\.org/);
  assert.ok(s.includes(String.raw`SUMMARY:Reunião\, com vírgula\; e ponto-e-vírgula`));
  for (const l of s.split('\r\n')) assert.ok(Buffer.byteLength(l) <= 75, l);
});

test('markdown escapa HTML e só aceita links seguros', () => {
  const h = markdown('# Título\n\n<script>alert(1)</script> **negrito** [ok](/privacidade) [mau](javascript:alert(1))\n\n| a | b |\n|---|---|\n| 1 | 2 |');
  assert.doesNotMatch(h, /<script>/);
  assert.match(h, /&lt;script&gt;/);
  assert.match(h, /<a href="\/privacidade">ok<\/a>/);
  assert.doesNotMatch(h, /href="javascript/);
  assert.match(h, /<table>/);
});

test('frontmatter de SKILL.md', () => {
  const { meta, corpo } = frontmatter('---\nname: x\ndescription: "Faz y"\n---\n# Corpo');
  assert.deepEqual(meta, { name: 'x', description: 'Faz y' });
  assert.equal(corpo.trim(), '# Corpo');
});
