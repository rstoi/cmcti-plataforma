#!/usr/bin/env node
// Uso:
//   node scripts/acervo.js sanitizar [arquivos...]   — limpa metadados no lugar
//   node scripts/acervo.js verificar                  — verifica todo o acervo + documentos.json (CI)
// Regras: todo arquivo em acervo/ precisa (1) estar listado em data/documentos.json com
// situacao "publicado" e sha256 correto; (2) não ter metadados pessoais; (3) não ter
// dado pessoal no texto extraível (DOCX sempre; PDF quando houver pdftotext).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const meta = require('../src/lib/metadados');
const lgpd = require('../src/lib/lgpd');

const RAIZ = path.resolve(__dirname, '..');
const ACERVO = path.join(RAIZ, 'acervo');

function listar(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? listar(path.join(dir, d.name)) : d.name.startsWith('.') || d.name === 'README.md' ? [] : [path.join(dir, d.name)]
  );
}

const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

function textoPdf(arq) {
  try {
    return execFileSync('pdftotext', ['-q', arq, '-'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  } catch {
    return null;
  }
}

function sanitizar(arquivos) {
  for (const arq of arquivos.length ? arquivos : listar(ACERVO)) {
    const buf = fs.readFileSync(arq);
    const { buffer, alteracoes } = meta.sanitizar(arq, buf);
    if (alteracoes) fs.writeFileSync(arq, buffer);
    console.log(`${alteracoes ? 'limpo ' : 'ok    '} ${path.relative(RAIZ, arq)} (${alteracoes} alteração(ões)) sha256=${sha(buffer)}`);
  }
}

function verificar() {
  const docs = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data', 'documentos.json'), 'utf8'));
  const porArquivo = new Map(docs.filter((d) => d.arquivo).map((d) => [d.arquivo, d]));
  let falhas = 0;
  const falha = (msg) => { falhas++; console.error('FALHA ' + msg); };
  let semPdftotext = false;
  try { execFileSync('pdftotext', ['-v'], { stdio: 'ignore' }); } catch (e) { semPdftotext = e.code === 'ENOENT'; }
  for (const arq of listar(ACERVO)) {
    const rel = path.relative(RAIZ, arq).replace(/\\/g, '/');
    const buf = fs.readFileSync(arq);
    const d = porArquivo.get(rel);
    if (!d) { falha(`${rel}: arquivo não catalogado em data/documentos.json`); continue; }
    if (d.situacao !== 'publicado') falha(`${rel}: catalogado com situacao=${d.situacao}, mas o arquivo está no acervo`);
    if (d.sha256 !== sha(buf)) falha(`${rel}: sha256 divergente (rode "npm run acervo:sanitizar" e atualize o catálogo)`);
    for (const p of meta.verificar(arq, buf)) falha(`${rel}: ${p.tipo} ${p.campo} = ${p.valor}`);
    if (arq.toLowerCase().endsWith('.pdf')) {
      const txt = textoPdf(arq);
      if (txt) {
        const r = lgpd.verificarTexto(txt);
        // No conteúdo dos atos oficiais só bloqueamos identificadores fortes (CPF, RG, cartão, e-mail nominal, telefone, dado sensível).
        for (const p of r.pessoais.filter((x) => !(['telefone', 'email'].includes(x.tipo) && (d.lgpd_permitidos || []).includes(x.trecho.trim())))) falha(`${rel}: conteúdo com ${p.rotulo}: ${lgpd.mascarar(p.trecho)}`);
      }
    }
    porArquivo.delete(rel);
  }
  for (const [rel, d] of porArquivo) if (d.situacao === 'publicado') falha(`${rel}: catalogado como publicado mas o arquivo não existe`);
  if (semPdftotext) console.warn('aviso: pdftotext ausente — texto de PDFs não verificado (metadados sim).');
  console.log(falhas ? `${falhas} falha(s)` : 'acervo OK');
  process.exitCode = falhas ? 1 : 0;
}

const [cmd, ...resto] = process.argv.slice(2);
if (cmd === 'sanitizar') sanitizar(resto.map((a) => path.resolve(a)));
else if (cmd === 'verificar') verificar();
else {
  console.log('uso: node scripts/acervo.js sanitizar [arquivos...] | verificar');
  process.exitCode = 2;
}
