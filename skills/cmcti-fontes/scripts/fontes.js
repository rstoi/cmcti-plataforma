#!/usr/bin/env node
// Verificador de fontes do squad do CMCTI: confere referências de um texto contra os dados abertos
// e encontra a fonte de um tema. Não usa rede nem IA; só data/*.json.
// Uso: fontes.js verificar <arquivo|-> [--estrito] [--json]
//      fontes.js citar <termos...> [--limite N]
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.resolve(__dirname, '../../..');
const ler = (c) => JSON.parse(fs.readFileSync(path.join(raiz, 'data', `${c}.json`), 'utf8'));

const reunioes = ler('reunioes');
const documentos = ler('documentos');
const deliberacoes = ler('deliberacoes');
const projetos = ler('projetos');
const propostas = ler('propostas');

const normal = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const dataBr = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const linkDe = {
  reuniao: (x) => `/reunioes/${x.id}`,
  documento: (x) => `/documentos/${x.id}`,
  deliberacao: (x) => `/deliberacoes#${x.id}`,
  projeto: (x) => `/pecti#${x.id}`,
  proposta: (x) => `/propostas/${x.id}`,
};
const todos = [
  ...reunioes.map((x) => ({ tipo: 'reuniao', x, titulo: x.titulo, data: x.data, texto: [x.titulo, x.local, ...(x.pauta || [])].join(' ') })),
  ...documentos.map((x) => ({ tipo: 'documento', x, titulo: x.titulo, data: x.data, texto: [x.titulo, x.emissor, x.descricao].join(' ') })),
  ...deliberacoes.map((x) => ({ tipo: 'deliberacao', x, titulo: x.titulo, data: (reunioes.find((r) => r.id === x.reuniao) || {}).data, texto: [x.titulo, x.descricao, x.resultado, x.responsavel].join(' ') })),
  ...projetos.map((x) => ({ tipo: 'projeto', x, titulo: x.titulo, data: x.atualizado, texto: [x.titulo, x.descricao, ...(x.marcos || [])].join(' ') })),
  ...propostas.map((x) => ({ tipo: 'proposta', x, titulo: x.titulo, data: undefined, texto: [x.titulo, x.problema, x.descricao].join(' ') })),
];
const porId = new Map(todos.map((t) => [t.x.id, t]));

const [cmd, ...args] = process.argv.slice(2);

if (cmd === 'citar') {
  const lim = args.includes('--limite') ? Number(args[args.indexOf('--limite') + 1]) || 10 : 10;
  const termos = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--limite').map(normal).filter((t) => t.length > 1);
  if (!termos.length) { console.error('uso: fontes.js citar <termos...> [--limite N]'); process.exit(2); }
  const achados = todos
    .map((t) => { const n = normal(t.texto); const tit = normal(t.titulo); return { t, nota: termos.reduce((s, q) => s + (n.includes(q) ? 1 : 0) + (tit.includes(q) ? 1 : 0), 0), todos: termos.every((q) => n.includes(q)) }; })
    .filter((a) => a.todos)
    .sort((a, b) => b.nota - a.nota || String(b.t.data || '').localeCompare(String(a.t.data || '')))
    .slice(0, lim);
  if (!achados.length) { console.log(`Nenhuma fonte nos dados abertos para: ${termos.join(' ')}. Não afirme sem fonte; registre a lacuna.`); process.exit(1); }
  console.log(`## Fontes para “${termos.join(' ')}”\n`);
  for (const { t } of achados) {
    const orig = t.x.url || t.x.fonte;
    console.log(`- [${t.tipo}] **${t.titulo}**${t.data ? ` (${dataBr(t.data)})` : ''} — ${linkDe[t.tipo](t.x)}${orig ? ` · origem: ${orig}` : ''}`);
  }
} else if (cmd === 'verificar') {
  const alvo = args.find((a) => !a.startsWith('--'));
  if (!alvo) { console.error('uso: fontes.js verificar <arquivo|-> [--estrito] [--json]'); process.exit(2); }
  const texto = fs.readFileSync(alvo === '-' ? 0 : alvo, 'utf8');
  const ok = []; const erros = []; const avisos = [];
  const frases = texto.split(/(?<=[.!?;])\s+|\n+/).filter((f) => f.trim());

  for (const f of frases) {
    // 1. reuniões citadas por número ("91ª reunião", "ata da 84ª")
    for (const m of f.matchAll(/\b(\d{1,3})\s*[ªºa]\s*(?:reuni[aã]o|ro\b)/gi)) {
      const n = Number(m[1]);
      const r = reunioes.find((x) => x.numero === n);
      if (!r) { erros.push(`${n}ª reunião não consta em data/reunioes.json: “${f.trim().slice(0, 90)}”`); continue; }
      const datas = [...f.matchAll(/\b(\d{2})\/(\d{2})\/(\d{4})\b/g)].map((d) => `${d[3]}-${d[2]}-${d[1]}`);
      if (datas.length && !datas.includes(r.data)) erros.push(`data divergente para a ${n}ª reunião: o texto diz ${datas.map(dataBr).join(', ')}, a fonte diz ${dataBr(r.data)} (${linkDe.reuniao(r)})`);
      else ok.push(`${n}ª reunião (${dataBr(r.data)}) — ${linkDe.reuniao(r)}`);
      if (/\bata\b/i.test(f)) {
        const ata = documentos.find((d) => d.tipo === 'ata' && (r.documentos || []).includes(d.id));
        if (!ata) avisos.push(`ata da ${n}ª reunião não está no acervo (lacuna registrada); cite a fonte usada`);
        else if (ata.situacao === 'nao_publicado') avisos.push(`ata da ${n}ª reunião registrada como não publicada: ${linkDe.documento(ata)}`);
      }
    }
    // 2. atos normativos
    for (const m of f.matchAll(/\b(Lei(?: Municipal| Complementar)?|Decreto|Portaria)\s+n?[ºo°.]*\s*([\d.]+)\s*\/\s*(\d{4})/gi)) {
      const num = m[2].replace(/\./g, '');
      const d = documentos.find((x) => normal(x.titulo).replace(/\./g, '').includes(`${num}/${m[3]}`));
      if (d) ok.push(`${m[1]} nº ${m[2]}/${m[3]} — ${linkDe.documento(d)}`);
      else avisos.push(`${m[1]} nº ${m[2]}/${m[3]} não está no catálogo de documentos; inclua o link oficial`);
    }
    // 3. identificadores dos dados abertos citados no texto (ex.: e091-consolidar-planos, ata-089)
    for (const m of f.matchAll(/\b([a-z]{1,9}\d{0,3}-[a-z0-9-]{2,})\b/g)) {
      if (!/\d/.test(m[1]) && !porId.has(m[1])) continue;
      const t = porId.get(m[1]);
      if (t) ok.push(`${m[1]} — ${linkDe[t.tipo](t.x)}`);
      else if (/^(ata|reuniao|d|e|i)\d{3}/.test(m[1]) || /^(ata|reuniao)-\d+/.test(m[1])) erros.push(`identificador inexistente nos dados abertos: ${m[1]}`);
    }
    // 4. números sem fonte (porcentagens, valores, quantidades) em frase sem link nem referência
    const temRef = /https?:\/\/|\/(reunioes|documentos|deliberacoes|pecti|propostas)\b|\bfonte\b|\b\d{1,3}\s*[ªº]\s*reuni/i.test(f);
    if (!temRef && /(\d+(?:[.,]\d+)?\s*%|R\$\s*\d|\b\d{2,}(?:[.,]\d+)?\s*(?:mil|milh[oõ]es|bilh[oõ]es|instituições|empresas|projetos|conselheiros|pessoas)\b)/i.test(f)) {
      avisos.push(`número sem fonte: “${f.trim().slice(0, 90)}”`);
    }
  }
  const uniq = (a) => [...new Set(a)];
  const r = { confirmadas: uniq(ok), erros: uniq(erros), avisos: uniq(avisos) };
  if (args.includes('--json')) console.log(JSON.stringify(r, null, 2));
  else {
    console.log(`## Verificação de fontes\n`);
    for (const x of r.confirmadas) console.log(`✓ ${x}`);
    for (const x of r.erros) console.log(`✗ ${x}`);
    for (const x of r.avisos) console.log(`! ${x}`);
    console.log(`\n${r.confirmadas.length} confirmada(s), ${r.erros.length} erro(s), ${r.avisos.length} aviso(s).`);
  }
  process.exitCode = r.erros.length || (args.includes('--estrito') && r.avisos.length) ? 1 : 0;
} else {
  console.error('uso: fontes.js verificar <arquivo|-> [--estrito] [--json] | citar <termos...> [--limite N]');
  process.exit(2);
}
