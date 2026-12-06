// Banco de dados SQLite (node:sqlite, sem dependências externas).
// Separação estrutural (LGPD privacy by design):
//   - tabelas PÚBLICAS: tudo o que pode ser publicado (dados abertos);
//   - tabela `contatos`: único lugar com dado pessoal, CIFRADO, com prazo de expiração;
//   - `auditoria`: trilha encadeada por hash, sem dado pessoal.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const MIGRACOES = [
  // 1 — esquema inicial
  `
  CREATE TABLE registros (
    colecao     TEXT NOT NULL,           -- instituicoes | reunioes | documentos | eventos | gts | projetos
    id          TEXT NOT NULL,
    dados       TEXT NOT NULL,           -- JSON público
    origem      TEXT NOT NULL DEFAULT 'acervo', -- acervo | contribuicao
    atualizado  TEXT NOT NULL,
    PRIMARY KEY (colecao, id)
  );
  CREATE TABLE contribuicoes (
    protocolo   TEXT PRIMARY KEY,
    tipo        TEXT NOT NULL,           -- evento | instituicao | documento | correcao
    dados       TEXT NOT NULL,           -- JSON público proposto (já verificado pelo filtro LGPD)
    estado      TEXT NOT NULL DEFAULT 'pendente', -- pendente | aprovada | recusada
    motivo      TEXT,
    ciencia     TEXT NOT NULL,           -- versão do termo de ciência aceito
    criado      TEXT NOT NULL,
    decidido    TEXT,
    contato_id  INTEGER REFERENCES contatos(id) ON DELETE SET NULL
  );
  CREATE TABLE chamados (
    protocolo   TEXT PRIMARY KEY,
    categoria   TEXT NOT NULL,           -- suporte | duvida | acesso | sugestao | incidente
    assunto     TEXT NOT NULL,
    descricao   TEXT NOT NULL,           -- texto mascarado (sem dados pessoais)
    estado      TEXT NOT NULL DEFAULT 'aberto', -- aberto | em_andamento | resolvido
    resposta    TEXT,
    criado      TEXT NOT NULL,
    atualizado  TEXT NOT NULL,
    contato_id  INTEGER REFERENCES contatos(id) ON DELETE SET NULL
  );
  CREATE TABLE solicitacoes_titular (
    protocolo   TEXT PRIMARY KEY,
    direito     TEXT NOT NULL,           -- LGPD art. 18
    detalhes    TEXT,                    -- mascarado
    estado      TEXT NOT NULL DEFAULT 'recebida', -- recebida | em_analise | atendida | negada
    resposta    TEXT,
    criado      TEXT NOT NULL,
    prazo       TEXT NOT NULL,           -- 15 dias (art. 19, II)
    concluido   TEXT,
    contato_id  INTEGER REFERENCES contatos(id) ON DELETE SET NULL
  );
  CREATE TABLE contatos (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    nome_cifrado  TEXT,
    email_cifrado TEXT NOT NULL,
    email_hash    TEXT NOT NULL,         -- HMAC p/ localizar pedidos do titular sem decifrar
    finalidade  TEXT NOT NULL,           -- contribuicao | chamado | titular
    base_legal  TEXT NOT NULL,           -- art. 7º
    criado      TEXT NOT NULL,
    expira      TEXT NOT NULL
  );
  CREATE INDEX contatos_expira ON contatos(expira);
  CREATE INDEX contatos_hash ON contatos(email_hash);
  CREATE TABLE auditoria (
    seq         INTEGER PRIMARY KEY AUTOINCREMENT,
    quando      TEXT NOT NULL,
    ator        TEXT NOT NULL,           -- papel/apelido do curador, nunca dado pessoal de terceiros
    acao        TEXT NOT NULL,
    alvo        TEXT,
    detalhe     TEXT,
    hash_ant    TEXT NOT NULL,
    hash        TEXT NOT NULL
  );
  CREATE TABLE meta (chave TEXT PRIMARY KEY, valor TEXT);
  `,
  // 2 — segurança: sessões encerradas antes do prazo e selo HMAC da trilha de auditoria
  `
  CREATE TABLE sessoes_revogadas (nonce TEXT PRIMARY KEY, expira INTEGER NOT NULL);
  ALTER TABLE auditoria ADD COLUMN selo TEXT;
  `,
];

function abrir(arquivo) {
  if (arquivo !== ':memory:') fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  const db = new DatabaseSync(arquivo);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  db.exec('CREATE TABLE IF NOT EXISTS _migracoes (versao INTEGER PRIMARY KEY, aplicada TEXT)');
  const atual = db.prepare('SELECT COALESCE(MAX(versao),0) v FROM _migracoes').get().v;
  for (let i = atual; i < MIGRACOES.length; i++) {
    db.exec('BEGIN');
    try {
      db.exec(MIGRACOES[i]);
      db.prepare('INSERT INTO _migracoes VALUES (?, ?)').run(i + 1, new Date().toISOString());
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  return db;
}

function transacao(db, fn) {
  db.exec('BEGIN');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

module.exports = { abrir, transacao, VERSAO_ESQUEMA: MIGRACOES.length };
