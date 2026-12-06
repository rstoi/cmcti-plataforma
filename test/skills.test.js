'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { frontmatter } = require('../src/lib/markdown');
const raiz = path.join(__dirname, '..');
const skills = fs.readdirSync(path.join(raiz, 'skills'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);

test('toda skill tem SKILL.md com name igual à pasta e descrição útil', () => {
  assert.ok(skills.length >= 10);
  for (const s of skills) {
    const { meta, corpo } = frontmatter(fs.readFileSync(path.join(raiz, 'skills', s, 'SKILL.md'), 'utf8'));
    assert.equal(meta.name, s);
    assert.ok(meta.description && meta.description.length > 60 && meta.description.length <= 1024, s);
    assert.ok(corpo.trim().length > 200, s);
  }
});

test('squad: registro coerente com as skills e com os níveis de autonomia', () => {
  const squad = JSON.parse(fs.readFileSync(path.join(raiz, 'skills', 'squad.json'), 'utf8'));
  const ids = new Set();
  const usadas = new Set();
  for (const a of squad.agentes) {
    assert.ok(!ids.has(a.id), 'id repetido: ' + a.id); ids.add(a.id);
    assert.ok(squad.camadas[a.camada], a.id + ': camada inválida');
    assert.ok(['ativo', 'parcial', 'proposto'].includes(a.situacao), a.id);
    assert.ok(Number.isInteger(a.autonomia) && a.autonomia >= 0 && a.autonomia <= 3, a.id + ': autonomia');
    assert.ok(a.responsavel && a.responsavel.length > 3, a.id + ': sem responsável humano');
    assert.ok(a.missao && a.skills.length, a.id);
    for (const s of a.skills) { assert.ok(skills.includes(s), a.id + ': skill inexistente ' + s); usadas.add(s); }
    if (a.situacao !== 'ativo') assert.ok(a.proxima_skill || a.situacao === 'parcial' || a.camada === 'publica', a.id + ': proposto sem próxima skill');
  }
  for (const s of skills) assert.ok(usadas.has(s), 'skill fora do squad: ' + s);
  assert.ok(squad.vedacoes_gerais.some((v) => /deliberar/.test(v)));
});

test('toda skill tem casos de avaliação e histórico de versões', () => {
  for (const s of skills) {
    const dir = path.join(raiz, 'skills', s);
    assert.ok(fs.existsSync(path.join(dir, 'CHANGELOG.md')), s + ': sem CHANGELOG.md');
    const { casos } = JSON.parse(fs.readFileSync(path.join(dir, 'avaliacoes.json'), 'utf8'));
    assert.ok(casos.length >= 2, s + ': poucos casos');
    const ids = new Set();
    for (const c of casos) {
      assert.ok(c.id && c.descricao && !ids.has(c.id), s + ': caso sem id/descrição ou repetido'); ids.add(c.id);
      assert.ok(c.args || c.documento_contem, s + '/' + c.id + ': caso sem verificação');
      if (c.args) assert.match(c.args[0], new RegExp('^skills/' + s + '/scripts/'), s + '/' + c.id);
    }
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

test('agenda: importar-ics valida, converte fuso e não duplica', () => {
  const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path'); const { execFileSync } = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmcti-ics-'));
  const raiz = path.resolve(__dirname, '..');
  fs.cpSync(path.join(raiz, 'src'), path.join(dir, 'src'), { recursive: true });
  fs.cpSync(path.join(raiz, 'skills'), path.join(dir, 'skills'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'data'));
  fs.writeFileSync(path.join(dir, 'data', 'eventos.json'), '[]\n');
  fs.writeFileSync(path.join(dir, 'package.json'), fs.readFileSync(path.join(raiz, 'package.json')));
  const ics = path.join(dir, 'a.ics');
  fs.writeFileSync(ics, ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'DTSTART:20270128T113000Z', 'SUMMARY:Curso de teste\, parte 1', 'URL:https://exemplo.org/e', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20270310', 'SUMMARY:Seminário aberto', 'URL:https://exemplo.org/s', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20270311', 'SUMMARY:Sem URL', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'));
  const run = () => execFileSync(process.execPath, [path.join(dir, 'skills/cmcti-agenda/scripts/agenda.js'), 'importar-ics', ics, '--fonte', 'teste'], { encoding: 'utf8' });
  assert.match(run(), /2 evento/);
  assert.match(run(), /0 evento/);
  const ev = JSON.parse(fs.readFileSync(path.join(dir, 'data', 'eventos.json'), 'utf8'));
  assert.equal(ev[0].inicio, '2027-01-28T08:30-03:00');
  assert.equal(ev[0].titulo, 'Curso de teste, parte 1');
  assert.equal(ev[0].categoria, 'capacitacao');
  assert.equal(ev[1].inicio, '2027-03-10');
});

test('skill cmcti-deliberacoes: incluir, mudar situação, pendências e avançar proposta', () => {
  const t = copiaIsolada();
  const s = 'skills/cmcti-deliberacoes/scripts/deliberacoes.js';
  let r = rodar(t, [s, 'incluir', '--reuniao', 'reuniao-090', '--tipo', 'encaminhamento', '--titulo', 'Enviar relatório do Sandbox', '--responsavel', 'SMDETI', '--prazo', '2026-11-30', '--fonte', 'Ata da 90ª reunião']);
  assert.equal(r.status, 0, r.stderr);
  r = rodar(t, [s, 'pendencias', '--data', '2026-12-06']);
  assert.match(r.stdout, /Enviar relatório do Sandbox\*\* — ATRASADO/);
  r = rodar(t, [s, 'situacao', 'e090-enviar-relatorio-do-sandbox', 'concluida']);
  assert.equal(r.status, 0, r.stderr);
  r = rodar(t, [s, 'incluir', '--reuniao', 'reuniao-999', '--tipo', 'informe', '--titulo', 'X', '--fonte', 'y']);
  assert.notEqual(r.status, 0);
  r = rodar(t, [s, 'incluir', '--reuniao', 'reuniao-090', '--tipo', 'informe', '--titulo', 'Contato', '--descricao', 'ligar para (19) 99876-5432', '--fonte', 'y']);
  assert.notEqual(r.status, 0);
  r = rodar(t, [s, 'proposta', 'cidades-mais-inteligentes', 'revisada', '--nota', 'Detalhamento recebido']);
  assert.equal(r.status, 0, r.stderr);
  const p = JSON.parse(fs.readFileSync(path.join(t, 'data/propostas.json'), 'utf8')).find((x) => x.id === 'cidades-mais-inteligentes');
  assert.equal(p.situacao, 'revisada');
  assert.match(p.historico.at(-1), /revisada — Detalhamento recebido/);
  assert.equal(rodar(t, ['scripts/verificar-dados.js']).status, 0);
});
