#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.resolve(__dirname, '../../..');
const { validar } = require(path.join(raiz, 'src/lib/esquemas'));
const lgpd = require(path.join(raiz, 'src/lib/lgpd'));
const ARQ = path.join(raiz, 'data/projetos.json');
const gts = JSON.parse(fs.readFileSync(path.join(raiz, 'data/gts.json'), 'utf8'));
const projetos = JSON.parse(fs.readFileSync(ARQ, 'utf8'));
const [cmd, ...args] = process.argv.slice(2);
const op = (n) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : undefined; };
const ROT = { proposto: 'Proposto', em_estruturacao: 'Em estruturação', em_execucao: 'Em execução', concluido: 'Concluído', suspenso: 'Suspenso' };
if (cmd === 'modelo') {
  const gt = gts.find((g) => g.id === op('gt'));
  console.log(`# Proposta de projeto estratégico — PECTI 2026-2028\n\n**GT / objetivo específico:** ${gt ? gt.nome : '(escolha: ' + gts.map((g) => g.id).join(', ') + ')'}\n\n**Título do projeto:**\n\n## 1. Problema / dor\n\n## 2. Parte do ecossistema impactada\n\n## 3. Projeto (o que será feito)\n\n## 4. Recursos necessários\n- Pessoas / instituições parceiras:\n- Financiamento (Fundo Municipal de Inovação, editais, contrapartidas):\n\n## 5. Indicadores e cronograma\n| Indicador | Meta | Prazo |\n|---|---|---|\n|  |  |  |\n\n## 6. Caráter estruturante\n\n---\n*Conteúdo público (CC BY 4.0). Não inclua dados pessoais nem informações proprietárias.*`);
} else if (cmd === 'status') {
  const p = projetos.find((x) => x.id === op('id'));
  if (!p) { console.error('projeto não encontrado'); process.exit(1); }
  if (op('situacao')) p.situacao = op('situacao');
  const marcos = args.flatMap((a, i) => (a === '--marco' ? [args[i + 1]] : []));
  if (marcos.length) p.marcos = [...(p.marcos || []), ...marcos];
  if (op('descricao')) p.descricao = op('descricao');
  p.atualizado = new Date().toISOString().slice(0, 10);
  const erros = validar('projetos', p);
  const v = lgpd.verificarObjeto(p, ['id']);
  if (erros.length || !v.ok) { console.error('✗ ' + [...erros, ...(v.ok ? [] : [lgpd.explicar(v.problemas)])].join('; ')); process.exit(1); }
  fs.writeFileSync(ARQ, '[\n' + projetos.map((x) => '  ' + JSON.stringify(x)).join(',\n') + '\n]\n');
  console.log(`✓ ${p.id}: ${ROT[p.situacao]}`);
} else if (cmd === 'relatorio') {
  for (const g of gts) {
    const ps = projetos.filter((p) => p.gt === g.id);
    console.log(`\n## ${g.nome} (${ps.length} projeto(s))`);
    for (const p of ps) console.log(`- **${p.titulo}** — ${ROT[p.situacao]} (atualizado em ${p.atualizado || '—'})${(p.marcos || []).length ? '\n  - ' + p.marcos.join('\n  - ') : ''}`);
  }
} else { console.error('uso: projeto.js modelo|status|relatorio [opções]'); process.exit(2); }
