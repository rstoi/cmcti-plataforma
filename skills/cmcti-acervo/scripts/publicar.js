#!/usr/bin/env node
// Sanitiza, verifica e cataloga um documento do acervo.
// Uso: publicar.js <arquivo> --id X --titulo "..." --tipo ata --data AAAA-MM-DD [--reuniao id] [--emissor "..."] [--fonte "..."] [--url URL]
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const raiz = path.resolve(__dirname, '../../..');
const meta = require(path.join(raiz, 'src/lib/metadados'));
const lgpd = require(path.join(raiz, 'src/lib/lgpd'));
const { validar } = require(path.join(raiz, 'src/lib/esquemas'));

const args = process.argv.slice(2);
const arq = args[0];
const op = (n) => { const i = args.indexOf('--' + n); return i > 0 ? args[i + 1] : undefined; };
// --permitir "trecho" (repetível): contato institucional conferido pela curadoria; nunca CPF, RG ou contato pessoal.
const permitidos = args.flatMap((a, i) => (a === '--permitir' ? [args[i + 1]] : []));
if (!arq || !op('id') || !op('titulo') || !op('tipo')) { console.error('uso: publicar.js <arquivo> --id X --titulo "..." --tipo ata --data AAAA-MM-DD [--reuniao id]'); process.exit(2); }
const rel = path.relative(raiz, path.resolve(arq)).replace(/\\/g, '/');
if (!rel.startsWith('acervo/')) { console.error('O arquivo precisa estar dentro de acervo/.'); process.exit(2); }

const { buffer, alteracoes } = meta.sanitizar(arq, fs.readFileSync(arq));
fs.writeFileSync(arq, buffer);
const problemas = meta.verificar(arq, buffer).map((p) => `${p.tipo} ${p.campo}: ${p.valor}`);
if (/\.pdf$/i.test(arq)) {
  try {
    const t = execFileSync('pdftotext', ['-q', arq, '-'], { encoding: 'utf8', maxBuffer: 1 << 26 });
    if (!t.trim()) problemas.push('PDF sem texto extraível (imagem escaneada): não é possível verificar — use nao_publicado ou obtenha versão com texto');
    for (const p of lgpd.verificarTexto(t).pessoais.filter((x) => !(['telefone', 'email'].includes(x.tipo) && permitidos.includes(x.trecho.trim())))) problemas.push(`conteúdo: ${p.rotulo} ${lgpd.mascarar(p.trecho)}`);
  } catch { problemas.push('pdftotext indisponível: instale poppler-utils para verificar o texto'); }
}
if (problemas.length) {
  console.error(`✗ não publicável (${alteracoes} metadado(s) limpo(s), mas restaram problemas):\n  - ` + problemas.join('\n  - '));
  process.exit(1);
}
const catalogo = path.join(raiz, 'data/documentos.json');
const anterior = JSON.parse(fs.readFileSync(catalogo, 'utf8')).find((d) => d.id === op('id')) || {};
const entrada = {
  id: op('id'), titulo: op('titulo'), tipo: op('tipo'), data: op('data'),
  emissor: op('emissor') || 'Prefeitura Municipal de Campinas - SMDETI', reuniao: op('reuniao'),
  situacao: 'publicado', arquivo: rel, sha256: crypto.createHash('sha256').update(buffer).digest('hex'),
  licenca: 'Documento público (Lei nº 12.527/2011 - LAI). Atos oficiais não têm proteção autoral (Lei nº 9.610/1998, art. 8º, IV).',
  url: op('url') || anterior.url, fonte: op('fonte') || anterior.fonte || 'Secretaria executiva do CMCTI',
  resumo: op('resumo') || anterior.resumo, lgpd_permitidos: permitidos.length ? permitidos : undefined,
};
Object.keys(entrada).forEach((k) => entrada[k] === undefined && delete entrada[k]);
const erros = validar('documentos', entrada);
if (erros.length) { console.error('✗ entrada inválida: ' + erros.join('; ')); process.exit(1); }
const docs = JSON.parse(fs.readFileSync(catalogo, 'utf8')).filter((d) => d.id !== entrada.id);
docs.push(entrada);
fs.writeFileSync(catalogo, '[\n' + docs.map((d) => '  ' + JSON.stringify(d)).join(',\n') + '\n]\n');
console.log(`✓ publicado: ${rel} (${alteracoes} metadado(s) limpo(s)); catálogo atualizado (${entrada.id}).`);
