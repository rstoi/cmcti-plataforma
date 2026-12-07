'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { ROTINAS, periodo } = require('../scripts/agentes-agendados.js');

const rot = (id) => ROTINAS.find((r) => r.id === id);
// horários em UTC; Brasília = UTC-3
test('rotina diária só vence depois do horário local', () => {
  assert.equal(periodo(rot('coordenador-ciclo'), new Date('2026-12-07T09:59:00Z')), null); // 06:59 BRT
  assert.equal(periodo(rot('coordenador-ciclo'), new Date('2026-12-07T10:00:00Z')), '2026-12-07'); // 07:00 BRT
  assert.equal(periodo(rot('coordenador-ciclo'), new Date('2026-12-08T02:00:00Z')), '2026-12-07'); // 23:00 BRT do dia 7
});
test('rotina semanal fica na semana da segunda-feira', () => {
  assert.equal(periodo(rot('articulacao-fomento'), new Date('2026-12-07T09:00:00Z')), null); // seg 06:00 BRT
  assert.equal(periodo(rot('articulacao-fomento'), new Date('2026-12-07T11:00:00Z')), 'sem-2026-12-07');
  assert.equal(periodo(rot('articulacao-fomento'), new Date('2026-12-10T11:00:00Z')), 'sem-2026-12-07'); // quinta
});
test('rotina mensal recupera o mês se o contêiner esteve parado no dia 1', () => {
  assert.equal(periodo(rot('indicadores-relatorio'), new Date('2027-01-01T10:00:00Z')), null); // 07:00 BRT, antes das 07:30
  assert.equal(periodo(rot('indicadores-relatorio'), new Date('2027-01-03T10:00:00Z')), '2027-01');
});
test('toda rotina pertence a um agente ativo do registro', () => {
  const squad = JSON.parse(fs.readFileSync(path.join(__dirname, '../skills/squad.json'), 'utf8'));
  const ids = new Set(squad.agentes.map((a) => a.id));
  for (const r of ROTINAS) assert.ok(ids.has(r.agente), r.id);
});
