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

const F = require(path.join(raiz, 'src/lib/fontes'));
const dados = Object.fromEntries(['reunioes', 'documentos', 'deliberacoes', 'projetos', 'propostas', 'gts', 'eventos', 'instituicoes'].map((c) => [c, ler(c)]));
const indice = F.indexar(dados);
const { normal, dataBr } = F;

const [cmd, ...args] = process.argv.slice(2);

if (cmd === 'citar') {
  const lim = args.includes('--limite') ? Number(args[args.indexOf('--limite') + 1]) || 10 : 10;
  const termos = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--limite').map(normal).filter((t) => t.length > 1);
  if (!termos.length) { console.error('uso: fontes.js citar <termos...> [--limite N]'); process.exit(2); }
  const { itens } = F.buscar(indice, termos, { limite: lim });
  if (!itens.length) { console.log(`Nenhuma fonte nos dados abertos para: ${termos.join(' ')}. Não afirme sem fonte; registre a lacuna.`); process.exit(1); }
  console.log(`## Fontes para “${termos.join(' ')}”
`);
  for (const t of itens) {
    const orig = t.x.url || t.x.fonte;
    console.log(`- [${t.tipo}] **${t.titulo}**${t.data ? ` (${dataBr(t.data)})` : ''} — ${t.link}${orig ? ` · origem: ${orig}` : ''}`);
  }
} else if (cmd === 'verificar') {
  const alvo = args.find((a) => !a.startsWith('--'));
  if (!alvo) { console.error('uso: fontes.js verificar <arquivo|-> [--estrito] [--json]'); process.exit(2); }
  const texto = fs.readFileSync(alvo === '-' ? 0 : alvo, 'utf8');
  const r = F.verificarTexto(indice, dados, texto);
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
