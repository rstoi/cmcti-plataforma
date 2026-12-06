'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { frontmatter } = require('../src/lib/markdown');
const raiz = path.join(__dirname, '..');
const skills = fs.readdirSync(path.join(raiz, 'skills'));

test('toda skill tem SKILL.md com name igual à pasta e descrição útil', () => {
  assert.ok(skills.length >= 10);
  for (const s of skills) {
    const { meta, corpo } = frontmatter(fs.readFileSync(path.join(raiz, 'skills', s, 'SKILL.md'), 'utf8'));
    assert.equal(meta.name, s);
    assert.ok(meta.description && meta.description.length > 60 && meta.description.length <= 1024, s);
    assert.ok(corpo.trim().length > 200, s);
  }
});

test('todos os scripts de skills passam na checagem de sintaxe', () => {
  for (const s of skills) {
    const dir = path.join(raiz, 'skills', s, 'scripts');
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js'))) execFileSync(process.execPath, ['--check', path.join(dir, f)]);
  }
});

// Executa as skills que escrevem em data/ numa cópia isolada do repositório.
function copiaIsolada() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cmcti-skills-'));
  for (const d of ['src', 'data', 'skills', 'acervo', 'scripts']) fs.cpSync(path.join(raiz, d), path.join(tmp, d), { recursive: true });
  fs.copyFileSync(path.join(raiz, 'package.json'), path.join(tmp, 'package.json'));
  return tmp;
}
const rodar = (cwd, args) => spawnSync(process.execPath, args, { cwd, encoding: 'utf8' });

test('skills de escrita: pauta/convite, ata, agenda, ecossistema, projeto e relatório', () => {
  const t = copiaIsolada();
  let r = rodar(t, ['skills/cmcti-pauta-convite/scripts/gerar.js', '--numero', '92', '--data', '2027-02-26', '--anfitria', 'puc-campinas', '--local', 'MESCLA', '--item', 'Status do Sandbox Regulatório', '--salvar']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /92ª Reunião Ordinária/);
  assert.match(r.stdout, /Aprovação da ata da 91ª reunião/);
  const notas = path.join(t, 'notas.json');
  fs.writeFileSync(notas, JSON.stringify({ numero: 92, data: '2027-02-26', local: 'MESCLA', pauta: ['Abertura', 'Status do Sandbox Regulatório'], deliberacoes: { 'Status do Sandbox Regulatório': 'Apresentado o ciclo II.' } }));
  r = rodar(t, ['skills/cmcti-ata/scripts/gerar.js', notas, '--registrar']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /ATA DA 92ª REUNIÃO ORDINÁRIA/);
  assert.match(r.stdout, /26 de fevereiro de 2027/);
  fs.writeFileSync(notas, JSON.stringify({ numero: 93, data: '2027-03-26', pauta: ['Abertura'], deliberacoes: { Abertura: 'Fulano ausente por licença médica, tel (19) 99876-5432' } }));
  r = rodar(t, ['skills/cmcti-ata/scripts/gerar.js', notas, '--registrar']);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /LGPD/);
  r = rodar(t, ['skills/cmcti-agenda/scripts/agenda.js', 'incluir', '--titulo', 'Demo Day', '--inicio', '2027-03-12T14:00-03:00', '--categoria', 'ecossistema', '--url', 'https://exemplo.org/d']);
  assert.equal(r.status, 0, r.stderr);
  r = rodar(t, ['skills/cmcti-agenda/scripts/agenda.js', 'incluir', '--titulo', 'X', '--inicio', '2027-03-12T14:00-03:00', '--descricao', 'CONFIDENCIAL']);
  assert.notEqual(r.status, 0);
  r = rodar(t, ['skills/cmcti-agenda/scripts/agenda.js', 'ics']);
  assert.match(r.stdout, /SUMMARY:Demo Day/);
  r = rodar(t, ['skills/cmcti-ecossistema/scripts/ecossistema.js', 'incluir', '--id', 'nova-ict', '--nome', 'Nova ICT', '--tipo', 'ict', '--fonte', 'teste']);
  assert.equal(r.status, 0, r.stderr);
  r = rodar(t, ['skills/cmcti-projeto-estrategico/scripts/projeto.js', 'status', '--id', 'hackathon', '--situacao', 'em_estruturacao', '--marco', 'Edital em 03/2027']);
  assert.equal(r.status, 0, r.stderr);
  r = rodar(t, ['skills/cmcti-projeto-estrategico/scripts/projeto.js', 'modelo', '--gt', 'talentos-futuro']);
  assert.match(r.stdout, /Caráter estruturante/);
  r = rodar(t, ['skills/cmcti-relatorio/scripts/relatorio.js']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Atas não disponíveis no acervo: .*84ª/);
  // tudo o que as skills gravaram continua válido
  r = rodar(t, ['scripts/verificar-dados.js']);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  fs.rmSync(t, { recursive: true, force: true });
});

test('skill LGPD: verifica texto pela entrada padrão', () => {
  const ok = spawnSync(process.execPath, ['skills/cmcti-lgpd-verificador/scripts/verificar.js', '-'], { cwd: raiz, input: 'Reunião do CMCTI', encoding: 'utf8' });
  assert.equal(ok.status, 0);
  const ruim = spawnSync(process.execPath, ['skills/cmcti-lgpd-verificador/scripts/verificar.js', '-'], { cwd: raiz, input: 'CPF 529.982.247-25 — confidencial', encoding: 'utf8' });
  assert.equal(ruim.status, 1);
  assert.doesNotMatch(ruim.stdout, /529\.982/);
});
