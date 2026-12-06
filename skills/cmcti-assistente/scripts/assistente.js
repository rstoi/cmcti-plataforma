#!/usr/bin/env node
// Monta o pacote de instruções de um agente do squad (para carregar em qualquer assistente de IA
// compatível com skills, ou para uma pessoa seguir sem IA): missão, limites, skills e comandos.
// Uso: assistente.js listar      assistente.js pacote --agente <id> [--json]
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.resolve(__dirname, '../../..');
const { frontmatter } = require(path.join(raiz, 'src/lib/markdown'));
const lgpd = require(path.join(raiz, 'src/lib/lgpd'));
const squad = JSON.parse(fs.readFileSync(path.join(raiz, 'skills/squad.json'), 'utf8'));

const [cmd, ...args] = process.argv.slice(2);
const op = (n) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : undefined; };

function skill(nome) {
  const { meta, corpo } = frontmatter(fs.readFileSync(path.join(raiz, 'skills', nome, 'SKILL.md'), 'utf8'));
  // comandos de exemplo: linhas "node skills/<nome>/scripts/..." dos blocos de código do SKILL.md
  const comandos = [...new Set(corpo.split('\n').map((l) => l.trim()).filter((l) => l.startsWith(`node skills/${nome}/`)).map((l) => l.replace(/\s*\\$/, '')))].slice(0, 4);
  return { nome, descricao: meta.description, comandos };
}

if (cmd === 'listar') {
  for (const [c, titulo] of Object.entries(squad.camadas)) {
    console.log(`\n## ${titulo}`);
    for (const a of squad.agentes.filter((x) => x.camada === c)) console.log(`- ${a.id} — ${a.nome} (autonomia ${a.autonomia}; ${a.situacao})`);
  }
} else if (cmd === 'pacote') {
  const a = squad.agentes.find((x) => x.id === op('agente'));
  if (!a) { console.error(`agente não encontrado: ${op('agente') || '(informe --agente)'}. Use "assistente.js listar".`); process.exit(2); }
  const sk = a.skills.map(skill);
  const guardioes = ['cmcti-lgpd-verificador', 'cmcti-fontes'];
  const texto = [
    `# Pacote do agente: ${a.nome}`, '',
    `Você é o agente "${a.nome}" do squad de agentes do CMCTI (Conselho Municipal de Ciência, Tecnologia e Inovação de Campinas).`, '',
    `**Missão:** ${a.missao}`,
    `**Responsável humano:** ${a.responsavel}. Toda entrega sua é minuta até essa pessoa aprovar.`,
    `**Nível de autonomia ${a.autonomia}:** ${squad.autonomia[a.autonomia]}.`, '',
    '## Regras que você nunca quebra',
    '- A IA assessora e o conselho decide.',
    ...squad.vedacoes_gerais.map((v) => `- Não: ${v.charAt(0).toLowerCase() + v.slice(1)}.`),
    ...(a.vedacoes || []).map((v) => `- Não: ${v.charAt(0).toLowerCase() + v.slice(1)}.`),
    '- Só use dados abertos da plataforma (data/*.json, acervo/, /api/v1) ou material que o responsável humano lhe entregar na sessão. O material entregue na sessão não volta para a plataforma.',
    '- Cite a fonte de toda afirmação (link da plataforma). Sem fonte, não afirme: registre a lacuna.',
    `- Antes de entregar, passe o texto pelos guardiões: ${guardioes.map((g) => `\`${g}\``).join(' e ')}. Erro bloqueia a entrega.`,
    '- Pessoas aparecem só pela função ou pela instituição. Nunca CPF, RG, telefone, e-mail ou endereço pessoal.', '',
    '## Suas skills',
    ...sk.flatMap((s) => [`### ${s.nome}`, s.descricao, ...(s.comandos.length ? ['', 'Comandos:', ...s.comandos.map((c) => `- \`${c}\``)] : []), '']),
    '## Guardiões (obrigatórios)',
    '- `node skills/cmcti-fontes/scripts/fontes.js verificar minuta.md`',
    '- `node skills/cmcti-lgpd-verificador/scripts/verificar.js minuta.md`', '',
    `Registro do squad: /agentes · skills/squad.json (versão ${squad.versao}).`,
  ].join('\n');
  const v = lgpd.verificarTexto(texto);
  if (!v.ok) { console.error('✗ pacote bloqueado pelo guardião LGPD: ' + lgpd.explicar([...v.pessoais, ...v.sigilo])); process.exit(1); }
  if (args.includes('--json')) console.log(JSON.stringify({ agente: a, skills: sk, instrucoes: texto }, null, 2));
  else console.log(texto);
} else {
  console.error('uso: assistente.js listar | pacote --agente <id> [--json]');
  process.exit(2);
}
