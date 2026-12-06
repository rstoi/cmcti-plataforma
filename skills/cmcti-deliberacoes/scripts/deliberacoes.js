#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.resolve(__dirname, '../../..');
const { validar, SITUACAO_ENC, SITUACAO_PROPOSTA } = require(path.join(raiz, 'src/lib/esquemas'));
const lgpd = require(path.join(raiz, 'src/lib/lgpd'));
const { situacaoEfetiva } = require(path.join(raiz, 'src/routes/gestao'));
const ARQ = path.join(raiz, 'data/deliberacoes.json');
const ARQ_P = path.join(raiz, 'data/propostas.json');
const ler = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const gravar = (f, l) => fs.writeFileSync(f, '[\n' + l.map((x) => '  ' + JSON.stringify(x)).join(',\n') + '\n]\n');
const hoje = () => new Date().toISOString().slice(0, 10);
const [cmd, ...args] = process.argv.slice(2);
const op = (n) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : undefined; };
const falhar = (m) => { console.error('✗ ' + m); process.exit(1); };
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);

if (cmd === 'incluir') {
  const lista = ler(ARQ);
  const reunioes = new Set(ler(path.join(raiz, 'data/reunioes.json')).map((r) => r.id));
  const tipo = op('tipo');
  const x = {
    id: op('id') || `${{ deliberacao: 'd', encaminhamento: 'e', informe: 'i' }[tipo] || 'x'}${(op('reuniao') || '').replace(/\D/g, '')}-${slug(op('titulo') || '')}`,
    reuniao: op('reuniao'), tipo, titulo: op('titulo'), descricao: op('descricao'), resultado: op('resultado'),
    responsavel: op('responsavel'), prazo: op('prazo'),
    situacao: op('situacao') || (tipo === 'informe' ? 'nao_se_aplica' : tipo === 'deliberacao' ? 'concluida' : 'pendente'),
    projeto: op('projeto'), proposta: op('proposta'), atualizado: hoje(), fonte: op('fonte'),
  };
  Object.keys(x).forEach((k) => x[k] === undefined && delete x[k]);
  const erros = validar('deliberacoes', x);
  if (!reunioes.has(x.reuniao)) erros.push(`reunião inexistente: ${x.reuniao}`);
  if (!x.fonte) erros.push('informe --fonte (ata ou documento público)');
  const v = lgpd.verificarObjeto(x, ['id']);
  if (!v.ok) erros.push(lgpd.explicar(v.problemas));
  if (erros.length) falhar(erros.join('; '));
  gravar(ARQ, [...lista.filter((y) => y.id !== x.id), x]);
  console.log(`✓ ${x.tipo} ${x.id} registrado`);
} else if (cmd === 'situacao') {
  const [id, sit] = args;
  if (!SITUACAO_ENC.includes(sit)) falhar(`situação inválida (${SITUACAO_ENC.join(', ')})`);
  const lista = ler(ARQ);
  const x = lista.find((y) => y.id === id);
  if (!x) falhar(`não encontrado: ${id}`);
  if (x.tipo === 'informe') falhar('informes não têm situação');
  x.situacao = sit; x.atualizado = hoje();
  gravar(ARQ, lista);
  console.log(`✓ ${id}: ${sit}`);
} else if (cmd === 'pendencias') {
  const ref = op('data') || hoje();
  const abertos = ler(ARQ).filter((x) => x.tipo === 'encaminhamento').map((x) => ({ ...x, ef: situacaoEfetiva(x, ref) }))
    .filter((x) => ['atrasada', 'pendente', 'em_andamento', 'a_confirmar'].includes(x.ef))
    .sort((a, b) => ['atrasada', 'pendente', 'em_andamento', 'a_confirmar'].indexOf(a.ef) - ['atrasada', 'pendente', 'em_andamento', 'a_confirmar'].indexOf(b.ef) || String(a.prazo || '9').localeCompare(String(b.prazo || '9')));
  const props = ler(ARQ_P).filter((p) => ['rascunho', 'em_discussao', 'revisada'].includes(p.situacao));
  const nome = { atrasada: 'ATRASADO', pendente: 'pendente', em_andamento: 'em andamento', a_confirmar: 'a confirmar' };
  console.log(`## Acompanhamento de encaminhamentos (referência ${ref})\n`);
  if (!abertos.length) console.log('Nenhum encaminhamento aberto.');
  for (const x of abertos) console.log(`- **${x.titulo}** — ${nome[x.ef]}${x.prazo ? `, prazo ${x.prazo.split('-').reverse().join('/')}` : ''}${x.responsavel ? ` · ${x.responsavel}` : ''} (${x.reuniao})`);
  console.log(`\n## Propostas em andamento\n`);
  for (const p of props) console.log(`- **${p.titulo}** — ${p.situacao.replace('_', ' ')}${p.proponente ? ` · ${p.proponente}` : ''}`);
} else if (cmd === 'proposta') {
  const [id, sit] = args;
  if (!SITUACAO_PROPOSTA.includes(sit)) falhar(`etapa inválida (${SITUACAO_PROPOSTA.join(', ')})`);
  const lista = ler(ARQ_P);
  const p = lista.find((y) => y.id === id);
  if (!p) falhar(`proposta não encontrada: ${id}`);
  const nota = op('nota');
  if (nota && !lgpd.verificarTexto(nota).ok) falhar('a nota contém possível dado pessoal');
  p.historico = [...(p.historico || []), `${hoje()}: ${sit.replace('_', ' ')}${nota ? ' — ' + nota : ''}`];
  p.situacao = sit; p.atualizado = hoje();
  const erros = validar('propostas', p);
  if (erros.length) falhar(erros.join('; '));
  gravar(ARQ_P, lista);
  console.log(`✓ proposta ${id}: ${sit}`);
} else { console.error('uso: deliberacoes.js incluir|situacao|pendencias|proposta [opções]'); process.exit(2); }
