'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const crypto = require('node:crypto');
const { abrir } = require('../src/lib/db');
const { Repositorio } = require('../src/lib/repositorio');

function novo() {
  const db = abrir(':memory:');
  const repo = new Repositorio(db, { chaveDados: crypto.randomBytes(32), chaveHmac: 'h', raiz: path.join(__dirname, '..') });
  repo.carregarAcervo(path.join(__dirname, '..', 'data'));
  return { db, repo };
}
const evento = { id: 'demo-day-2027-03-12', titulo: 'Demo Day', inicio: '2027-03-12T14:00-03:00', categoria: 'ecossistema', fonte: 'teste' };

test('carga do acervo e consultas', () => {
  const { repo } = novo();
  assert.ok(repo.listar('reunioes').length >= 16);
  assert.equal(repo.obter('reunioes', 'reuniao-086').numero, 86);
  assert.equal(repo.listar('instituicoes', { tipo: 'ict' }).every((i) => i.tipo === 'ict'), true);
  assert.equal(repo.listar('nada'), null);
});

test('contribuição exige ciência, valida esquema e filtra LGPD', () => {
  const { repo } = novo();
  assert.match(repo.registrarContribuicao({ tipo: 'evento', dados: evento, ciente: false }).erro, /ciência/);
  assert.match(repo.registrarContribuicao({ tipo: 'evento', dados: { ...evento, inicio: 'amanhã' }, ciente: true }).erro, /inicio/);
  const r = repo.registrarContribuicao({ tipo: 'evento', dados: { ...evento, descricao: 'info: (19) 99876-5432' }, ciente: true });
  assert.match(r.erro, /telefone/);
  assert.equal(r.problemas[0].campo, 'descricao');
  const doc = repo.registrarContribuicao({ tipo: 'documento', dados: { id: 'doc-x', titulo: 'X', tipo: 'ata', situacao: 'publicado', arquivo: 'acervo/x.pdf' }, ciente: true });
  assert.match(doc.erro, /somente_link/);
});

test('fluxo completo: contribuição com contato cifrado → aprovação → publicação → auditoria', () => {
  const { repo, db } = novo();
  const { protocolo } = repo.registrarContribuicao({ tipo: 'evento', dados: evento, ciente: true, contato: { nome: 'Ana', email: 'ana@exemplo.org' } });
  assert.match(protocolo, /^CTB-\d{8}-[0-9A-F]{10}$/);
  const bruto = db.prepare('SELECT * FROM contatos').get();
  assert.doesNotMatch(JSON.stringify(bruto), /ana@exemplo|Ana/);
  assert.equal(repo.lerContato(bruto.id).email, 'ana@exemplo.org');
  assert.equal(repo.listarContribuicoes()[0].tem_contato, true);
  assert.equal(repo.listarContribuicoes()[0].contato_id, undefined);
  repo.decidirContribuicao(protocolo, { aprovar: true, motivo: 'ok', ator: 'cur1' });
  assert.equal(repo.obter('eventos', evento.id).titulo, 'Demo Day');
  assert.equal(repo.consultarProtocolo(protocolo.toLowerCase()).estado, 'aprovada');
  assert.match(repo.decidirContribuicao(protocolo, { aprovar: true, ator: 'cur1' }).erro, /já decidida/);
  assert.equal(repo.verificarAuditoria().integra, true);
  // recarregar o acervo não apaga contribuições aprovadas
  repo.carregarAcervo(path.join(__dirname, '..', 'data'));
  assert.ok(repo.obter('eventos', evento.id));
});

test('auditoria detecta adulteração', () => {
  const { repo, db } = novo();
  repo.auditar('a', 'x', null, null);
  repo.auditar('b', 'y', null, null);
  db.prepare("UPDATE auditoria SET ator = 'z' WHERE seq = 1").run();
  assert.deepEqual(repo.verificarAuditoria(), { integra: false, quebra_em: 1 });
});

test('retenção: contatos vencidos são expurgados', () => {
  const { repo, db } = novo();
  repo.abrirChamado({ categoria: 'duvida', assunto: 'a', descricao: 'b', contato: { email: 'x@y.org' } });
  assert.equal(db.prepare('SELECT COUNT(*) n FROM contatos').get().n, 1);
  assert.equal(repo.expurgar(new Date(Date.now() + 179 * 864e5)), 0);
  assert.equal(repo.expurgar(new Date(Date.now() + 181 * 864e5)), 1);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM chamados WHERE contato_id IS NULL').get().n, 1);
});

test('chamado mascara dados pessoais na descrição e exige e-mail', () => {
  const { repo, db } = novo();
  assert.match(repo.abrirChamado({ categoria: 'suporte', assunto: 'a', descricao: 'b', contato: {} }).erro, /e-mail/);
  const { protocolo } = repo.abrirChamado({ categoria: 'suporte', assunto: 'ajuda', descricao: 'meu CPF 529.982.247-25 e tel (19) 99876-5432', contato: { email: 'x@y.org' } });
  const c = db.prepare('SELECT descricao FROM chamados WHERE protocolo = ?').get(protocolo);
  assert.doesNotMatch(c.descricao, /529\.982|99876/);
});

test('direitos do titular: acesso gera pacote; eliminação apaga contatos e preserva o pedido', () => {
  const { repo, db } = novo();
  repo.abrirChamado({ categoria: 'duvida', assunto: 'a', descricao: 'b', contato: { email: 'Tit@Exemplo.org' } });
  repo.registrarContribuicao({ tipo: 'evento', dados: evento, ciente: true, contato: { email: 'tit@exemplo.org' } });
  const acesso = repo.registrarSolicitacaoTitular({ direito: 'acesso', contato: { email: 'tit@exemplo.org' } });
  const dias = (new Date(acesso.prazo) - Date.now()) / 864e5;
  assert.ok(dias > 14.9 && dias <= 15.01);
  const r1 = repo.atenderSolicitacaoTitular(acesso.protocolo, { decisao: 'atendida', resposta: 'segue', ator: 'dpo' });
  assert.equal(r1.pacote.contatos.length, 3);
  assert.equal(r1.pacote.chamados.length, 1);
  assert.equal(r1.pacote.contribuicoes.length, 1);
  const elim = repo.registrarSolicitacaoTitular({ direito: 'eliminacao', contato: { email: 'tit@exemplo.org' } });
  const r2 = repo.atenderSolicitacaoTitular(elim.protocolo, { decisao: 'atendida', resposta: 'feito', ator: 'dpo' });
  assert.equal(r2.eliminados, 3); // chamado, contribuição e pedido de acesso
  assert.equal(db.prepare('SELECT COUNT(*) n FROM contatos').get().n, 1); // só o do pedido de eliminação (prova)
  assert.equal(repo.consultarProtocolo(elim.protocolo).estado, 'atendida');
  assert.match(repo.registrarSolicitacaoTitular({ direito: 'invalido', contato: { email: 'a@b.c' } }).erro, /inválido/);
});

test('exportação de dados abertos nunca inclui contatos', () => {
  const { repo } = novo();
  repo.registrarContribuicao({ tipo: 'evento', dados: evento, ciente: true, contato: { email: 'z@z.org' } });
  assert.doesNotMatch(JSON.stringify(repo.exportarTudo()), /z@z\.org|cifrado|email/);
});
