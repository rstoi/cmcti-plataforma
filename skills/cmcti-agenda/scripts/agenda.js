#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.resolve(__dirname, '../../..');
const { validar } = require(path.join(raiz, 'src/lib/esquemas'));
const lgpd = require(path.join(raiz, 'src/lib/lgpd'));
const { ics } = require(path.join(raiz, 'src/lib/formatos'));
const ARQ = path.join(raiz, 'data/eventos.json');
const [cmd, ...args] = process.argv.slice(2);
const op = (n) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : undefined; };
const eventos = JSON.parse(fs.readFileSync(ARQ, 'utf8'));
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
if (cmd === 'incluir') {
  const e = { id: op('id') || `${slug(op('titulo') || '')}-${(op('inicio') || '').slice(0, 10)}`, titulo: op('titulo'), inicio: op('inicio'), fim: op('fim'), local: op('local'), organizador: op('organizador'), categoria: op('categoria') || 'ecossistema', url: op('url'), gratuito: args.includes('--gratuito') || undefined, descricao: op('descricao'), fonte: op('fonte') || 'Cadastro pela curadoria' };
  Object.keys(e).forEach((k) => e[k] === undefined && delete e[k]);
  const erros = validar('eventos', e);
  const v = lgpd.verificarObjeto(e, ['id', 'url']);
  if (erros.length || !v.ok) { console.error('✗ ' + [...erros, ...(v.ok ? [] : [lgpd.explicar(v.problemas)])].join('; ')); process.exit(1); }
  fs.writeFileSync(ARQ, '[\n' + [...eventos.filter((x) => x.id !== e.id), e].map((x) => '  ' + JSON.stringify(x)).join(',\n') + '\n]\n');
  console.log(`✓ evento ${e.id} incluído`);
} else if (cmd === 'proximos') {
  const dias = Number(op('dias') || 30);
  const hoje = new Date();
  const lim = new Date(hoje.getTime() + dias * 864e5);
  const lista = eventos.filter((e) => new Date(e.inicio) >= new Date(hoje.toISOString().slice(0, 10)) && new Date(e.inicio) <= lim).sort((a, b) => a.inicio.localeCompare(b.inicio));
  if (!lista.length) console.log(`Nenhum evento nos próximos ${dias} dias.`);
  for (const e of lista) console.log(`• ${e.inicio.slice(8, 10)}/${e.inicio.slice(5, 7)} ${e.inicio.slice(11, 16)} — ${e.titulo}${e.local ? ' (' + e.local + ')' : ''}${e.url ? '\n  ' + e.url : ''}`);
} else if (cmd === 'ics') process.stdout.write(ics(eventos));
else { console.error('uso: agenda.js incluir|proximos|ics [opções]'); process.exit(2); }
