#!/usr/bin/env node
// Agente de normas e regimento: consulta o marco legal e as regras de funcionamento do CMCTI,
// separando o que está confirmado (com fonte) do que aguarda o regimento interno.
// Uso: normas.js consultar [tema|termos]   normas.js marco-legal   normas.js lacunas
//      normas.js checar-convocacao --reuniao-em AAAA-MM-DD --convite-em AAAA-MM-DD
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.resolve(__dirname, '../../..');
const S = require(path.join(raiz, 'src/lib/squad'));
const P = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'parametros.json'), 'utf8'));

const [cmd, ...args] = process.argv.slice(2);
const { op, tem } = S.opcoes(args);
const ctx = S.carregar(raiz);
const br = S.F.dataBr;
const fonteDe = (f) => { const it = ctx.indice.porId.get(f); return it ? `${it.titulo} — ${it.link}` : f; };
const AVISO = '> Consulta informativa do agente de normas. Não é parecer jurídico: dúvidas vão à Presidência, à Secretaria Executiva e, se preciso, à Procuradoria do Município.';
const sai = (texto) => S.entregar(texto, ctx, { agente: 'Normas e regimento', responsavel: 'Presidência e Secretaria Executiva', json: tem('json') });
const regra = (r) => `- **${r.tema}** — ${r.situacao === 'confirmada' ? r.regra : `A CONFIRMAR: ${r.regra}`}\n  - Fonte: ${fonteDe(r.fonte)}`;

if (cmd === 'consultar') {
  const termos = args.filter((a) => !a.startsWith('--')).map(S.F.normal);
  const achou = termos.length ? P.regras.filter((r) => termos.every((t) => S.F.normal(`${r.tema} ${r.regra}`).includes(t))) : P.regras;
  if (!achou.length) {
    console.log(`Nenhuma regra registrada sobre “${termos.join(' ')}”. Temas disponíveis: ${P.regras.map((r) => r.tema).join(', ')}. Não presuma a regra: consulte o regimento interno com a Secretaria Executiva.`);
    process.exit(1);
  }
  sai([`# Regras de funcionamento do CMCTI${termos.length ? ` — ${termos.join(' ')}` : ''}`, '', AVISO, '', ...achou.map(regra)].join('\n'));
} else if (cmd === 'marco-legal') {
  const linhas = ['# Marco legal do CMCTI', '', AVISO, ''];
  for (const m of P.marco_legal) {
    const d = ctx.dados.documentos.find((x) => x.id === m.documento);
    linhas.push(`- **${d ? d.titulo : m.documento}**${d && d.data ? ` (${br(d.data)})` : ''} — ${m.papel}. ${d && d.url ? `Texto oficial: ${d.url}` : ''} (/documentos/${m.documento})`);
  }
  sai(linhas.join('\n'));
} else if (cmd === 'lacunas') {
  const ab = P.regras.filter((r) => r.situacao !== 'confirmada');
  sai(['# Regras ainda a confirmar', '', `${ab.length} tema(s) dependem do regimento interno ou do texto integral das leis. Até lá, o agente não afirma essas regras.`, '', ...ab.map(regra)].join('\n'));
} else if (cmd === 'checar-convocacao') {
  const reuniao = op('reuniao-em'); const convite = op('convite-em');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(reuniao || '') || !/^\d{4}-\d{2}-\d{2}$/.test(convite || '')) { console.error('uso: normas.js checar-convocacao --reuniao-em AAAA-MM-DD --convite-em AAAA-MM-DD'); process.exit(2); }
  const dias = Math.round((new Date(reuniao) - new Date(convite)) / 864e5);
  const prazo = P.regras.find((r) => r.tema === 'convocacao-prazo');
  const linhas = ['# Checagem da convocação', '', AVISO, '', `- Reunião em ${br(reuniao)}; convocação em ${br(convite)}: **${dias} dia(s) de antecedência**.`];
  if (dias < 0) { linhas.push('- A convocação é posterior à reunião: corrija as datas.'); console.error(linhas.join('\n')); process.exit(1); }
  if (prazo.situacao === 'confirmada' && Number.isInteger(prazo.valor_dias)) {
    linhas.push(dias >= prazo.valor_dias ? `- Atende ao prazo mínimo de ${prazo.valor_dias} dia(s) (${fonteDe(prazo.fonte)}).` : `- **NÃO atende** ao prazo mínimo de ${prazo.valor_dias} dia(s) (${fonteDe(prazo.fonte)}).`);
    process.exitCode = dias >= prazo.valor_dias ? 0 : 1;
  } else {
    const pratica = P.regras.find((r) => r.tema === 'convocacao');
    linhas.push(`- Prazo mínimo regimental: **a confirmar** (${prazo.fonte}).`, `- Referência de prática: ${pratica.regra} (${fonteDe(pratica.fonte)})`,
      dias >= 4 ? '- A antecedência não é menor que a prática observada.' : '- **Antecedência menor que a prática observada:** confirme com a Secretaria Executiva antes de publicar.');
  }
  const r = S.revisar(linhas.join('\n'), ctx);
  console.log(linhas.join('\n'));
  if (!r.ok) { console.error(r.bloqueios.join('\n')); process.exitCode = 1; }
} else {
  console.error('uso: normas.js consultar [termos] | marco-legal | lacunas | checar-convocacao --reuniao-em AAAA-MM-DD --convite-em AAAA-MM-DD');
  process.exit(2);
}
