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
else if (cmd === 'importar-ics') {
  // Importa uma agenda pública em iCalendar (RFC 5545). Só eventos com URL pública; valida esquema e LGPD; não duplica.
  const arq = args[0] && !args[0].startsWith('--') ? args[0] : null;
  if (!arq) { console.error('uso: agenda.js importar-ics <arquivo.ics> --fonte "..." [--categoria ecossistema] [--prefixo x] [--simular]'); process.exit(2); }
  const fonte = op('fonte');
  if (!fonte) { console.error('✗ informe --fonte (origem pública da agenda)'); process.exit(2); }
  const linhas = fs.readFileSync(arq, 'utf8').replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const desc = (v) => v.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();
  const data = (prop, v) => {
    if (/VALUE=DATE/.test(prop) || /^\d{8}$/.test(v)) return `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`;
    const m = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/);
    if (!m) return undefined;
    if (!m[7]) return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}-03:00`;
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - 3 * 3600e3); // America/Sao_Paulo (sem horário de verão)
    return d.toISOString().slice(0, 16) + '-03:00';
  };
  const lidos = [];
  let atual = null;
  for (const l of linhas) {
    if (l === 'BEGIN:VEVENT') atual = {};
    else if (l === 'END:VEVENT') { if (atual) lidos.push(atual); atual = null; }
    else if (atual) {
      const i = l.indexOf(':');
      if (i < 0) continue;
      const [nome, ...params] = l.slice(0, i).split(';');
      atual[nome] = { v: l.slice(i + 1), p: params.join(';') };
    }
  }
  const orgDe = (url) => {
    const h = (() => { try { return new URL(url).hostname; } catch { return ''; } })();
    return { 'ital.agricultura.sp.gov.br': 'ITAL - Instituto de Tecnologia de Alimentos', 'www.ciespcampinas.org.br': 'CIESP Campinas' }[h] || undefined;
  };
  const chave = (e) => `${slug(e.titulo)}|${e.inicio.slice(0, 10)}`;
  const existentes = new Set(eventos.map(chave));
  const novos = [];
  let ignorados = 0;
  for (const r of lidos) {
    if (!r.SUMMARY || !r.DTSTART || !r.URL) { ignorados++; continue; }
    const e = {
      titulo: desc(r.SUMMARY.v).slice(0, 200),
      inicio: data(r.DTSTART.p, r.DTSTART.v),
      fim: r.DTEND ? data(r.DTEND.p, r.DTEND.v) : undefined,
      organizador: orgDe(r.URL.v),
      categoria: op('categoria') || (/\bcurso\b/i.test(r.SUMMARY.v) ? 'capacitacao' : 'ecossistema'),
      url: r.URL.v,
      descricao: r.DESCRIPTION ? desc(r.DESCRIPTION.v).slice(0, 2000) : undefined,
      fonte,
    };
    if (!e.inicio) { ignorados++; continue; }
    e.id = `${op('prefixo') ? op('prefixo') + '-' : ''}${slug(e.titulo).slice(0, 48)}-${e.inicio.slice(0, 10)}`.replace(/-+$/, '');
    Object.keys(e).forEach((k) => e[k] === undefined && delete e[k]);
    if (existentes.has(chave(e))) { ignorados++; continue; }
    const erros = validar('eventos', e);
    const v = lgpd.verificarObjeto(e, ['id', 'url']);
    if (erros.length || !v.ok) { console.error(`✗ ${e.titulo}: ${[...erros, ...(v.ok ? [] : [lgpd.explicar(v.problemas)])].join('; ')}`); ignorados++; continue; }
    existentes.add(chave(e));
    novos.push(e);
  }
  if (!args.includes('--simular') && novos.length)
    fs.writeFileSync(ARQ, '[\n' + [...eventos, ...novos].map((x) => '  ' + JSON.stringify(x)).join(',\n') + '\n]\n');
  console.log(`✓ ${novos.length} evento(s) ${args.includes('--simular') ? 'seriam importados' : 'importado(s)'}; ${ignorados} ignorado(s) (duplicados, sem URL/data ou reprovados).`);
} else { console.error('uso: agenda.js incluir|proximos|ics|importar-ics [opções]'); process.exit(2); }
