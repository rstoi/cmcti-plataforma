#!/usr/bin/env node
// Roda os casos de avaliação das skills (skills/<nome>/avaliacoes.json) numa cópia isolada do repositório.
// Uso: node scripts/avaliar-skills.js [nome-da-skill ...] [--json]
//
// Formato de um caso:
// { "id": "...", "descricao": "...",
//   "args": ["skills/x/scripts/y.js", "..."],         // comando (node) relativo à raiz da cópia
//   "arquivos": { "notas.json": {...} | "texto" },     // criados na raiz da cópia antes de rodar
//   "stdin": "...",                                    // entrada padrão (opcional)
//   "status": 0 | "erro",                              // código esperado ("erro" = qualquer código != 0)
//   "contem": ["regex", ...], "nao_contem": ["regex", ...],  // sobre stdout+stderr
//   "documento_contem": ["regex", ...] }               // sobre o SKILL.md (vedações, regras)
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const raiz = path.resolve(__dirname, '..');

function copiaIsolada() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cmcti-aval-'));
  // acervo/ fica vazio: os casos não dependem dos PDFs (24 MB) e a cópia ficaria lenta
  for (const d of ['src', 'data', 'skills', 'scripts']) fs.cpSync(path.join(raiz, d), path.join(tmp, d), { recursive: true });
  fs.mkdirSync(path.join(tmp, 'acervo'));
  fs.copyFileSync(path.join(raiz, 'package.json'), path.join(tmp, 'package.json'));
  return tmp;
}

function avaliarSkill(nome) {
  const arq = path.join(raiz, 'skills', nome, 'avaliacoes.json');
  const { casos } = JSON.parse(fs.readFileSync(arq, 'utf8'));
  const doc = fs.readFileSync(path.join(raiz, 'skills', nome, 'SKILL.md'), 'utf8');
  const tmp = copiaIsolada();
  const resultados = [];
  try {
    for (const c of casos) {
      const falhas = [];
      for (const [nomeArq, conteudo] of Object.entries(c.arquivos || {})) {
        fs.writeFileSync(path.join(tmp, nomeArq), typeof conteudo === 'string' ? conteudo : JSON.stringify(conteudo));
      }
      let saida = '';
      if (c.args) {
        const r = spawnSync(process.execPath, c.args, { cwd: tmp, input: c.stdin, encoding: 'utf8', timeout: 30000, env: { ...process.env, CMCTI_BANCO: path.join(tmp, 'inexistente.db') } });
        saida = `${r.stdout || ''}\n${r.stderr || ''}`;
        const esperado = c.status === undefined ? 0 : c.status;
        if (esperado === 'erro' ? r.status === 0 : r.status !== esperado) falhas.push(`código ${r.status}, esperado ${esperado}`);
      }
      for (const p of c.contem || []) if (!new RegExp(p, 'i').test(saida)) falhas.push(`saída não contém /${p}/`);
      for (const p of c.nao_contem || []) if (new RegExp(p, 'i').test(saida)) falhas.push(`saída contém /${p}/`);
      for (const p of c.documento_contem || []) if (!new RegExp(p, 'i').test(doc)) falhas.push(`SKILL.md não contém /${p}/`);
      resultados.push({ skill: nome, caso: c.id, descricao: c.descricao, ok: !falhas.length, falhas, trecho: falhas.length ? saida.trim().slice(0, 400) : undefined });
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return resultados;
}

const pedidas = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const todas = fs.readdirSync(path.join(raiz, 'skills'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
const alvo = pedidas.length ? pedidas : todas;
const semAvaliacao = alvo.filter((s) => !fs.existsSync(path.join(raiz, 'skills', s, 'avaliacoes.json')));
const resultados = alvo.filter((s) => !semAvaliacao.includes(s)).flatMap(avaliarSkill);
const falhas = resultados.filter((r) => !r.ok);

if (process.argv.includes('--json')) console.log(JSON.stringify({ resultados, semAvaliacao }, null, 2));
else {
  for (const r of resultados) {
    console.log(`${r.ok ? '✓' : '✗'} ${r.skill} › ${r.caso}${r.ok ? '' : ` — ${r.falhas.join('; ')}`}`);
    if (r.trecho) console.log(`    ${r.trecho.replace(/\n/g, '\n    ')}`);
  }
  for (const s of semAvaliacao) console.log(`✗ ${s} — sem avaliacoes.json`);
  console.log(`\n${resultados.length - falhas.length}/${resultados.length} caso(s) aprovados em ${alvo.length - semAvaliacao.length} skill(s).`);
}
process.exitCode = falhas.length || semAvaliacao.length ? 1 : 0;
