#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.resolve(__dirname, '../../..');
const { validar } = require(path.join(raiz, 'src/lib/esquemas'));
const lgpd = require(path.join(raiz, 'src/lib/lgpd'));
const ARQ = path.join(raiz, 'data/instituicoes.json');
const [cmd, ...args] = process.argv.slice(2);
const op = (n) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : undefined; };
const lista = JSON.parse(fs.readFileSync(ARQ, 'utf8'));
const salvar = (l) => fs.writeFileSync(ARQ, '[\n' + l.map((x) => '  ' + JSON.stringify(x)).join(',\n') + '\n]\n');
(async () => {
  if (cmd === 'incluir') {
    const i = { id: op('id'), nome: op('nome'), sigla: op('sigla'), tipo: op('tipo'), segmento_cmcti: op('segmento'), membro_cmcti: args.includes('--membro') || undefined, site: op('site'), cidade: op('cidade') || 'Campinas', descricao: op('descricao'), fonte: op('fonte') };
    Object.keys(i).forEach((k) => i[k] === undefined && delete i[k]);
    const erros = validar('instituicoes', i);
    const v = lgpd.verificarObjeto(i, ['id', 'site']);
    if (erros.length || !v.ok) { console.error('✗ ' + [...erros, ...(v.ok ? [] : [lgpd.explicar(v.problemas)])].join('; ')); process.exit(1); }
    salvar([...lista.filter((x) => x.id !== i.id), i]);
    console.log(`✓ ${i.id} salvo`);
  } else if (cmd === 'listar') {
    for (const i of lista.filter((x) => (!op('tipo') || x.tipo === op('tipo')) && (!op('segmento') || x.segmento_cmcti === op('segmento')))) console.log(`${i.id}\t${i.tipo}\t${i.segmento_cmcti || '-'}\t${i.nome}\t${i.site || ''}`);
  } else if (cmd === 'checar-sites') {
    let falhas = 0;
    for (const i of lista.filter((x) => x.site)) {
      try {
        const r = await fetch(i.site, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(15000), headers: { 'User-Agent': 'cmcti-plataforma-aberta/1.0 (verificacao de links)' } });
        console.log(`${r.ok ? 'ok ' : 'ERR'} ${r.status} ${i.id} ${i.site}`);
        if (!r.ok) falhas++;
      } catch (e) { falhas++; console.log(`ERR --- ${i.id} ${i.site} (${e.cause ? e.cause.code || e.message : e.message})`); }
    }
    process.exitCode = falhas ? 1 : 0;
  } else { console.error('uso: ecossistema.js incluir|listar|checar-sites [opções]'); process.exit(2); }
})();
