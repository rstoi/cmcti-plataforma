#!/usr/bin/env node
// Coordenador do squad: cronograma e situação do ciclo de uma reunião do CMCTI (D-20 a D+30).
// Uso: ciclo.js cronograma --data AAAA-MM-DD [--numero N]
//      ciclo.js situacao  --data AAAA-MM-DD [--numero N] [--hoje AAAA-MM-DD]
'use strict';
const path = require('node:path');
const raiz = path.resolve(__dirname, '../../..');
const S = require(path.join(raiz, 'src/lib/squad'));
const { situacaoEfetiva } = require(path.join(raiz, 'src/routes/gestao'));

const [cmd, ...args] = process.argv.slice(2);
const { op, tem } = S.opcoes(args);
const data = op('data');
if (!['cronograma', 'situacao'].includes(cmd) || !/^\d{4}-\d{2}-\d{2}$/.test(data || '')) {
  console.error('uso: ciclo.js cronograma|situacao --data AAAA-MM-DD [--numero N] [--hoje AAAA-MM-DD] [--json]');
  process.exit(2);
}
const ctx = S.carregar(raiz);
const { reunioes, documentos, deliberacoes } = ctx.dados;
const ultimo = Math.max(...reunioes.filter((r) => r.numero).map((r) => r.numero));
const numero = Number(op('numero')) || (reunioes.find((r) => r.data === data && r.numero) || {}).numero || ultimo + 1;
const id = `reuniao-${String(numero).padStart(3, '0')}`;
const reuniao = reunioes.find((r) => r.id === id);
const anterior = reunioes.filter((r) => r.numero && r.numero < numero).sort((a, b) => b.numero - a.numero)[0];
const hoje = op('hoje') || S.hojeIso();
const br = S.F.dataBr;

// Passos do ciclo (seção 7 de docs/SQUAD-AGENTES.md)
const PASSOS = [
  { d: -20, agente: 'Coordenador do squad', entrega: 'Encaminhamentos vencendo e pedidos de pauta', comando: `node skills/cmcti-deliberacoes/scripts/deliberacoes.js pendencias --data ${data}`, responsavel: 'Secretaria Executiva' },
  { d: -15, agente: 'Pauta e convite', entrega: 'Minuta de pauta e convite', comando: `node skills/cmcti-pauta-convite/scripts/gerar.js --numero ${numero} --data ${data} --item "..."`, responsavel: 'Presidência aprova' },
  { d: -10, agente: 'Normas e regimento', entrega: 'Checagem do prazo de convocação e do quórum', comando: `node skills/cmcti-normas/scripts/normas.js checar-convocacao --reuniao-em ${data} --convite-em AAAA-MM-DD`, responsavel: 'Secretaria Executiva' },
  { d: -7, agente: 'PECTI e projetos (por GT)', entrega: 'Situação de cada GT para o expediente', comando: 'node skills/cmcti-projeto-estrategico/scripts/projeto.js relatorio', responsavel: 'Coordenações dos GTs validam' },
  { d: -3, agente: 'Assistentes individuais', entrega: 'Briefings da Presidência e dos conselheiros', comando: `node skills/cmcti-briefing/scripts/briefing.js --numero ${numero}`, responsavel: 'Cada pessoa' },
  { d: 0, agente: 'Ata e deliberações', entrega: 'Estrutura de notas para a Secretaria preencher na reunião', comando: `node skills/cmcti-ata/scripts/gerar.js notas-${numero}.json`, responsavel: 'Secretaria Executiva' },
  { d: 3, agente: 'Ata e deliberações', entrega: 'Minuta de ata e encaminhamentos estruturados', comando: `node skills/cmcti-ata/scripts/gerar.js notas-${numero}.json --registrar`, responsavel: 'Secretaria Executiva revisa' },
  { d: 5, agente: 'Comunicação', entrega: 'Nota pública pós-reunião', comando: `node skills/cmcti-comunicacao/scripts/comunicacao.js nota --reuniao ${id}`, responsavel: 'Presidência aprova' },
  { d: 30, agente: 'Acervo e memória', entrega: 'Ata aprovada na reunião seguinte publicada no acervo', comando: `node skills/cmcti-acervo/scripts/publicar.js acervo/atas/ata-${String(numero).padStart(3, '0')}-${data}.docx --id ata-${String(numero).padStart(3, '0')} --titulo "..." --tipo ata --data ${data} --reuniao ${id}`, responsavel: 'Plenário aprova; curadoria publica' },
].map((p) => ({ ...p, quando: S.somarDias(data, p.d) }));

// Evidências nos dados abertos para cada passo (o que já aconteceu)
const encReuniao = deliberacoes.filter((x) => x.reuniao === id);
const ataDe = (r) => r && documentos.find((d) => d.tipo === 'ata' && (r.documentos || []).includes(d.id) && d.situacao === 'publicado');
const evidencia = {
  '-15': reuniao ? `pauta registrada (${(reuniao.pauta || []).length} itens) — /reunioes/${id}` : null,
  '3': encReuniao.length ? `${encReuniao.length} registro(s) de deliberação/encaminhamento — /deliberacoes` : null,
  '30': ataDe(reuniao) ? `ata no acervo — /documentos/${ataDe(reuniao).id}` : null,
};
const abertos = deliberacoes.filter((x) => x.tipo === 'encaminhamento').map((x) => ({ x, ef: situacaoEfetiva(x, data) }));
const atrasados = abertos.filter((a) => a.ef === 'atrasada');
const pendentes = abertos.filter((a) => ['pendente', 'em_andamento', 'a_confirmar'].includes(a.ef));

const linhas = [];
linhas.push(`# Ciclo da ${numero}ª Reunião Ordinária do CMCTI — ${br(data)}`, '');
if (reuniao) linhas.push(`Reunião registrada nos dados abertos: /reunioes/${id} (${reuniao.situacao}).`, '');
else linhas.push(`Reunião ainda não registrada nos dados abertos (a pauta registra com \`--salvar\`).`, '');

if (cmd === 'cronograma') {
  linhas.push('| Quando | Passo | Agente | Entrega | Responsável |', '|---|---|---|---|---|');
  for (const p of PASSOS) linhas.push(`| ${br(p.quando)} | D${p.d >= 0 ? '+' : ''}${p.d} | ${p.agente} | ${p.entrega} | ${p.responsavel} |`);
  linhas.push('', '## Comandos de cada passo', ...PASSOS.map((p) => `- D${p.d >= 0 ? '+' : ''}${p.d}: \`${p.comando}\``));
} else {
  linhas.push(`Situação em ${br(hoje)}:`, '', '| Passo | Prazo | Situação | Evidência |', '|---|---|---|---|');
  let atrasadosCiclo = 0;
  for (const p of PASSOS) {
    const ev = evidencia[String(p.d)];
    const verificavel = ['-15', '3', '30'].includes(String(p.d));
    const sit = ev ? 'feito' : p.quando > hoje ? 'a fazer' : p.quando === hoje ? 'hoje' : verificavel ? 'ATRASADO' : 'prazo passou (confirmar com o responsável)';
    if (sit === 'ATRASADO') atrasadosCiclo++;
    linhas.push(`| D${p.d >= 0 ? '+' : ''}${p.d} ${p.entrega} | ${br(p.quando)} | ${sit} | ${ev || '—'} |`);
  }
  linhas.push('', '## Encaminhamentos do conselho na data da reunião',
    `- Atrasados: ${atrasados.length}${atrasados.length ? ' — ' + atrasados.map((a) => `${a.x.titulo} (/deliberacoes#${a.x.id})`).join('; ') : ''}`,
    `- Em aberto: ${pendentes.length}`);
  if (anterior) {
    const ata = ataDe(anterior);
    linhas.push('', `## Ata a aprovar: ${anterior.numero}ª reunião (${br(anterior.data)})`, ata ? `- Disponível no acervo: /documentos/${ata.id}` : `- Não está no acervo: pedir à Secretaria Executiva antes da reunião (item "Aprovação da ata da ${anterior.numero}ª reunião").`);
  }
  if (atrasadosCiclo) linhas.push('', `**${atrasadosCiclo} passo(s) com evidência esperada estão atrasados.**`);
}
const n3 = String(numero).padStart(3, '0');
S.entregar(linhas.join('\n'), ctx, {
  agente: 'Coordenador do squad', responsavel: 'Secretaria Executiva', json: tem('json'),
  planejado: reuniao ? undefined : { numeros: [numero], prefixos: [`reuniao-${n3}`, `ata-${n3}`] },
});
