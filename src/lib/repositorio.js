// Camada de serviço: dados abertos, contribuições, chamados, direitos do titular,
// retenção e auditoria. Toda regra LGPD estrutural passa por aqui.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { transacao } = require('./db');
const { validar, COLECOES } = require('./esquemas');
const lgpd = require('./lgpd');
const cripto = require('./cripto');

const VERSAO_CIENCIA = '2026-12-05';
const DIAS = 24 * 60 * 60 * 1000;
// Prazos de retenção de dados de contato (documentados em docs/lgpd/RETENCAO.md)
const RETENCAO_DIAS = { contribuicao: 90, chamado: 180, titular: 365 * 5 };
const PRAZO_TITULAR_DIAS = 15; // LGPD art. 19, II
const DIREITOS = {
  confirmacao: 'Confirmação da existência de tratamento (art. 18, I)',
  acesso: 'Acesso aos dados (art. 18, II)',
  correcao: 'Correção de dados incompletos, inexatos ou desatualizados (art. 18, III)',
  anonimizacao: 'Anonimização, bloqueio ou eliminação (art. 18, IV)',
  portabilidade: 'Portabilidade (art. 18, V)',
  eliminacao: 'Eliminação dos dados tratados com consentimento (art. 18, VI)',
  compartilhamento: 'Informação sobre compartilhamento (art. 18, VII)',
  revogacao: 'Revogação do consentimento (art. 18, IX)',
  oposicao: 'Oposição a tratamento (art. 18, § 2º)',
};

const agora = () => new Date().toISOString();

class Repositorio {
  constructor(db, { chaveDados, chaveHmac, chaveSelo, raiz }) {
    // Selo da auditoria: HMAC com segredo do servidor. Quem só tem acesso ao banco não consegue
    // reescrever a trilha e recalcular a cadeia sem ser detectado.
    this.chaveSelo = chaveSelo || chaveHmac + ':auditoria';
    this.db = db;
    this.chave = chaveDados; // Buffer(32)
    this.chaveHmac = chaveHmac;
    this.raiz = raiz;
  }

  // ---------- dados abertos ----------
  carregarAcervo(dirDados) {
    const resumo = {};
    transacao(this.db, () => {
      this.db.prepare("DELETE FROM registros WHERE origem = 'acervo'").run();
      const ins = this.db.prepare(
        "INSERT OR REPLACE INTO registros (colecao, id, dados, origem, atualizado) VALUES (?, ?, ?, 'acervo', ?)"
      );
      for (const col of COLECOES) {
        const arq = path.join(dirDados, `${col}.json`);
        if (!fs.existsSync(arq)) continue;
        const itens = JSON.parse(fs.readFileSync(arq, 'utf8'));
        for (const it of itens) {
          const erros = validar(col, it);
          if (erros.length) throw new Error(`${col}/${it.id}: ${erros.join('; ')}`);
          ins.run(col, it.id, JSON.stringify(it), agora());
        }
        resumo[col] = itens.length;
      }
    });
    return resumo;
  }

  listar(colecao, filtro = {}) {
    if (!COLECOES.includes(colecao)) return null;
    let itens = this.db
      .prepare('SELECT dados, origem FROM registros WHERE colecao = ?')
      .all(colecao)
      .map((r) => JSON.parse(r.dados));
    for (const [k, v] of Object.entries(filtro)) {
      if (v === undefined || v === '') continue;
      if (k === 'q') {
        const q = String(v).toLowerCase();
        itens = itens.filter((i) => JSON.stringify(i).toLowerCase().includes(q));
      } else itens = itens.filter((i) => String(i[k]) === String(v));
    }
    const chave = { reunioes: 'data', eventos: 'inicio', documentos: 'data' }[colecao];
    if (chave) itens.sort((a, b) => String(b[chave] || '').localeCompare(String(a[chave] || '')));
    else itens.sort((a, b) => String(a.nome || a.titulo || a.id).localeCompare(String(b.nome || b.titulo || b.id), 'pt-BR'));
    return itens;
  }

  obter(colecao, id) {
    if (id == null || id === '') return null; // node:sqlite (Node 24) recusa undefined como parâmetro
    const r = this.db.prepare('SELECT dados FROM registros WHERE colecao = ? AND id = ?').get(colecao, id);
    return r ? JSON.parse(r.dados) : null;
  }

  exportarTudo() {
    const out = {};
    for (const c of COLECOES) out[c] = this.listar(c);
    return out;
  }

  // ---------- contatos (único dado pessoal; cifrado e com validade) ----------
  _criarContato({ nome, email, finalidade, baseLegal }) {
    if (!this.chave) throw new Error('CMCTI_CHAVE_DADOS não configurada: não é possível guardar contato.');
    const criado = new Date();
    const expira = new Date(criado.getTime() + RETENCAO_DIAS[finalidade] * DIAS);
    const r = this.db
      .prepare(
        `INSERT INTO contatos (nome_cifrado, email_cifrado, email_hash, finalidade, base_legal, criado, expira)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        nome ? cripto.cifrar(this.chave, nome) : null,
        cripto.cifrar(this.chave, email.trim().toLowerCase()),
        cripto.hmac(this.chaveHmac, email.trim().toLowerCase()),
        finalidade,
        baseLegal,
        criado.toISOString(),
        expira.toISOString()
      );
    return Number(r.lastInsertRowid);
  }

  lerContato(id) {
    const c = this.db.prepare('SELECT * FROM contatos WHERE id = ?').get(id);
    if (!c) return null;
    return {
      id: c.id,
      nome: c.nome_cifrado ? cripto.decifrar(this.chave, c.nome_cifrado) : null,
      email: cripto.decifrar(this.chave, c.email_cifrado),
      finalidade: c.finalidade,
      base_legal: c.base_legal,
      criado: c.criado,
      expira: c.expira,
    };
  }

  /** Dados de um titular (art. 18, II e V) — localizados por HMAC do e-mail. */
  dadosDoTitular(email) {
    const h = cripto.hmac(this.chaveHmac, String(email).trim().toLowerCase());
    const contatos = this.db.prepare('SELECT id FROM contatos WHERE email_hash = ?').all(h).map((r) => this.lerContato(r.id));
    const ids = contatos.map((c) => c.id);
    const em = (tabela) =>
      ids.length ? this.db.prepare(`SELECT protocolo FROM ${tabela} WHERE contato_id IN (${ids.map(() => '?').join(',')})`).all(...ids).map((r) => r.protocolo) : [];
    return { contatos, contribuicoes: em('contribuicoes'), chamados: em('chamados'), solicitacoes: em('solicitacoes_titular') };
  }

  /** Eliminação a pedido do titular (art. 18, VI). Mantém o protocolo da solicitação em curso. */
  eliminarTitular(email, manterContatoId = null) {
    const h = cripto.hmac(this.chaveHmac, String(email).trim().toLowerCase());
    const r = this.db.prepare('DELETE FROM contatos WHERE email_hash = ? AND id IS NOT ?').run(h, manterContatoId);
    return Number(r.changes);
  }

  /** Expurgo por prazo de retenção (executado diariamente). */
  expurgar(referencia = new Date()) {
    this.db.prepare('DELETE FROM sessoes_revogadas WHERE expira <= ?').run(referencia.getTime());
    const r = this.db.prepare('DELETE FROM contatos WHERE expira <= ?').run(referencia.toISOString());
    const n = Number(r.changes);
    if (n) this.auditar('sistema', 'retencao.expurgo', 'contatos', `${n} contato(s) eliminado(s) por prazo`);
    return n;
  }

  // ---------- contribuições ----------
  registrarContribuicao({ tipo, dados, ciente, contato }) {
    if (!ciente) return { erro: 'É necessário declarar ciência de que o conteúdo será público e aberto.' };
    const colecao = { evento: 'eventos', instituicao: 'instituicoes', documento: 'documentos', proposta: 'propostas', correcao: null }[tipo];
    if (colecao === undefined) return { erro: 'Tipo de contribuição inválido.' };
    if (colecao) {
      const erros = validar(colecao, dados);
      if (erros.length) return { erro: 'Dados inválidos: ' + erros.join('; ') };
      if (colecao === 'propostas' && dados.situacao !== 'rascunho') return { erro: 'Propostas enviadas pelo público entram como rascunho.' };
      if (colecao === 'documentos' && dados.situacao !== 'somente_link')
        return { erro: 'Contribuições de documentos são aceitas apenas como link público (situacao = somente_link).' };
    }
    const v = lgpd.verificarObjeto(dados, ['id', 'url', 'site', 'arquivo', 'sha256', 'lgpd_permitidos', 'fonte_url']);
    if (!v.ok) return { erro: lgpd.explicar(v.problemas), problemas: v.problemas.map((p) => ({ campo: p.campo, tipo: p.rotulo })) };
    const protocolo = cripto.protocolo('CTB');
    transacao(this.db, () => {
      const contatoId = contato && contato.email
        ? this._criarContato({ ...contato, finalidade: 'contribuicao', baseLegal: 'art. 7º, I (consentimento) — retorno sobre a contribuição' })
        : null;
      this.db
        .prepare('INSERT INTO contribuicoes (protocolo, tipo, dados, ciencia, criado, contato_id) VALUES (?, ?, ?, ?, ?, ?)')
        .run(protocolo, tipo, JSON.stringify(dados), VERSAO_CIENCIA, agora(), contatoId);
    });
    return { protocolo };
  }

  listarContribuicoes(estado = 'pendente') {
    return this.db
      .prepare('SELECT protocolo, tipo, dados, estado, motivo, criado, decidido, contato_id FROM contribuicoes WHERE estado = ? ORDER BY criado')
      .all(estado)
      .map((r) => ({ ...r, dados: JSON.parse(r.dados), tem_contato: r.contato_id != null, contato_id: undefined }));
  }

  decidirContribuicao(protocolo, { aprovar, motivo, ator }) {
    const c = this.db.prepare('SELECT * FROM contribuicoes WHERE protocolo = ?').get(protocolo);
    if (!c) return { erro: 'Contribuição não encontrada.' };
    if (c.estado !== 'pendente') return { erro: 'Contribuição já decidida.' };
    const dados = JSON.parse(c.dados);
    transacao(this.db, () => {
      if (aprovar) {
        const colecao = { evento: 'eventos', instituicao: 'instituicoes', documento: 'documentos', proposta: 'propostas' }[c.tipo];
        if (colecao) {
          // Revalida no momento da publicação (defesa em profundidade).
          const v = lgpd.verificarObjeto(dados, ['id', 'url', 'site', 'arquivo', 'sha256', 'lgpd_permitidos', 'fonte_url']);
          if (!v.ok) throw new Error(lgpd.explicar(v.problemas));
          this.db
            .prepare("INSERT OR REPLACE INTO registros (colecao, id, dados, origem, atualizado) VALUES (?, ?, ?, 'contribuicao', ?)")
            .run(colecao, dados.id, JSON.stringify(dados), agora());
        }
      }
      this.db
        .prepare('UPDATE contribuicoes SET estado = ?, motivo = ?, decidido = ? WHERE protocolo = ?')
        .run(aprovar ? 'aprovada' : 'recusada', motivo || null, agora(), protocolo);
      this.auditar(ator, aprovar ? 'contribuicao.aprovar' : 'contribuicao.recusar', protocolo, motivo || null);
    });
    return { ok: true };
  }

  consultarProtocolo(protocolo) {
    const p = String(protocolo || '').trim().toUpperCase();
    const c = this.db.prepare('SELECT protocolo, tipo, estado, motivo, criado, decidido FROM contribuicoes WHERE protocolo = ?').get(p);
    if (c) return { natureza: 'contribuição', ...c };
    const h = this.db.prepare('SELECT protocolo, categoria, assunto, estado, resposta, criado, atualizado FROM chamados WHERE protocolo = ?').get(p);
    if (h) return { natureza: 'chamado de suporte', ...h };
    const s = this.db.prepare('SELECT protocolo, direito, estado, resposta, criado, prazo, concluido FROM solicitacoes_titular WHERE protocolo = ?').get(p);
    if (s) return { natureza: 'solicitação de titular (LGPD)', ...s };
    return null;
  }

  // ---------- suporte e assistência ----------
  abrirChamado({ categoria, assunto, descricao, contato }) {
    const cats = ['suporte', 'duvida', 'acesso', 'sugestao', 'incidente'];
    if (!cats.includes(categoria)) return { erro: 'Categoria inválida.' };
    if (!assunto || !descricao) return { erro: 'Informe assunto e descrição.' };
    if (!contato || !contato.email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contato.email))
      return { erro: 'Informe um e-mail válido para receber a resposta (fica cifrado e é apagado após o prazo).' };
    const protocolo = cripto.protocolo('SUP');
    transacao(this.db, () => {
      const contatoId = this._criarContato({ ...contato, finalidade: 'chamado', baseLegal: 'art. 7º, I e V — atendimento solicitado pelo titular' });
      const t = agora();
      this.db
        .prepare('INSERT INTO chamados (protocolo, categoria, assunto, descricao, criado, atualizado, contato_id) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(protocolo, categoria, lgpd.mascarar(assunto).slice(0, 200), lgpd.mascarar(descricao).slice(0, 4000), t, t, contatoId);
    });
    return { protocolo };
  }

  listarChamados(estado) {
    const sql = estado ? 'SELECT * FROM chamados WHERE estado = ? ORDER BY criado' : 'SELECT * FROM chamados ORDER BY criado DESC';
    return (estado ? this.db.prepare(sql).all(estado) : this.db.prepare(sql).all()).map((r) => ({ ...r, contato_id: undefined, tem_contato: r.contato_id != null }));
  }

  responderChamado(protocolo, { estado, resposta, ator }) {
    if (!['aberto', 'em_andamento', 'resolvido'].includes(estado)) return { erro: 'Estado inválido.' };
    const r = this.db.prepare('UPDATE chamados SET estado = ?, resposta = ?, atualizado = ? WHERE protocolo = ?').run(estado, lgpd.mascarar(resposta || ''), agora(), protocolo);
    if (!Number(r.changes)) return { erro: 'Chamado não encontrado.' };
    this.auditar(ator, 'chamado.atualizar', protocolo, estado);
    return { ok: true };
  }

  // ---------- direitos do titular (LGPD art. 18) ----------
  registrarSolicitacaoTitular({ direito, detalhes, contato }) {
    if (!DIREITOS[direito]) return { erro: 'Direito inválido.' };
    if (!contato || !contato.email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contato.email))
      return { erro: 'Informe o e-mail usado na plataforma para localizarmos seus dados.' };
    const protocolo = cripto.protocolo('LGPD');
    const criado = new Date();
    const prazo = new Date(criado.getTime() + PRAZO_TITULAR_DIAS * DIAS);
    transacao(this.db, () => {
      const contatoId = this._criarContato({ ...contato, finalidade: 'titular', baseLegal: 'art. 7º, II — cumprimento de obrigação legal (art. 18 e 19)' });
      this.db
        .prepare('INSERT INTO solicitacoes_titular (protocolo, direito, detalhes, criado, prazo, contato_id) VALUES (?, ?, ?, ?, ?, ?)')
        .run(protocolo, direito, lgpd.mascarar(detalhes || '').slice(0, 4000), criado.toISOString(), prazo.toISOString(), contatoId);
    });
    return { protocolo, prazo: prazo.toISOString() };
  }

  listarSolicitacoesTitular() {
    return this.db
      .prepare('SELECT * FROM solicitacoes_titular ORDER BY prazo')
      .all()
      .map((r) => ({ ...r, contato_id: undefined, vencida: !r.concluido && r.prazo < agora() }));
  }

  /** Atende uma solicitação. Para acesso/portabilidade devolve o pacote de dados; para eliminação, apaga. */
  atenderSolicitacaoTitular(protocolo, { decisao, resposta, ator }) {
    const s = this.db.prepare('SELECT * FROM solicitacoes_titular WHERE protocolo = ?').get(protocolo);
    if (!s) return { erro: 'Solicitação não encontrada.' };
    const contato = s.contato_id ? this.lerContato(s.contato_id) : null;
    let pacote = null;
    let eliminados = 0;
    if (decisao === 'atendida' && contato) {
      if (['acesso', 'portabilidade', 'confirmacao', 'compartilhamento'].includes(s.direito)) pacote = this.dadosDoTitular(contato.email);
      if (['anonimizacao', 'eliminacao', 'revogacao', 'oposicao'].includes(s.direito)) eliminados = this.eliminarTitular(contato.email, s.contato_id);
    }
    this.db
      .prepare('UPDATE solicitacoes_titular SET estado = ?, resposta = ?, concluido = ? WHERE protocolo = ?')
      .run(decisao, lgpd.mascarar(resposta || ''), ['atendida', 'negada'].includes(decisao) ? agora() : null, protocolo);
    this.auditar(ator, 'titular.' + decisao, protocolo, `${s.direito}${eliminados ? `; ${eliminados} registro(s) eliminado(s)` : ''}`);
    return { ok: true, pacote, eliminados, contato };
  }

  // ---------- auditoria encadeada ----------
  auditar(ator, acao, alvo, detalhe) {
    this.legadoAuditoria();
    const ult = this.db.prepare('SELECT hash FROM auditoria ORDER BY seq DESC LIMIT 1').get();
    const hashAnt = ult ? ult.hash : '0'.repeat(64);
    const quando = agora();
    const hash = cripto.sha256([hashAnt, quando, ator, acao, alvo || '', detalhe || ''].join('|'));
    this.db
      .prepare('INSERT INTO auditoria (quando, ator, acao, alvo, detalhe, hash_ant, hash, selo) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(quando, String(ator), acao, alvo || null, detalhe ? lgpd.mascarar(detalhe) : null, hashAnt, hash, cripto.hmac(this.chaveSelo, hash));
  }

  // Marco da selagem: último seq sem selo, gravado uma única vez e protegido por HMAC.
  // Retorna null se o marco sumiu depois de já existirem registros selados (adulteração).
  legadoAuditoria() {
    const m = this.db.prepare("SELECT valor FROM meta WHERE chave = 'auditoria_legado'").get();
    if (!m) {
      if (this.db.prepare('SELECT 1 FROM auditoria WHERE selo IS NOT NULL LIMIT 1').get()) return null;
      const n = this.db.prepare('SELECT COALESCE(MAX(seq), 0) n FROM auditoria').get().n;
      this.db.prepare("INSERT INTO meta (chave, valor) VALUES ('auditoria_legado', ?)").run(`${n}.${cripto.hmac(this.chaveSelo, 'legado:' + n)}`);
      return Number(n);
    }
    const [n, sel] = String(m.valor).split('.');
    return sel && cripto.igualSeguro(sel, cripto.hmac(this.chaveSelo, 'legado:' + n)) ? Number(n) : null;
  }

  // ---------- sessões de curadoria encerradas ----------
  revogarSessao(nonce, expira) {
    this.db.prepare('INSERT OR IGNORE INTO sessoes_revogadas (nonce, expira) VALUES (?, ?)').run(String(nonce), Number(expira) || Date.now() + 8 * 3600e3);
  }
  sessaoRevogada(nonce) {
    return !!this.db.prepare('SELECT 1 FROM sessoes_revogadas WHERE nonce = ?').get(String(nonce));
  }

  // Resultado memorizado enquanto o banco não muda (qualquer escrita, inclusive adulteração direta,
  // invalida) e por no máximo 60 s: /saude e /transparencia não viram amplificador de CPU.
  verificarAuditoria() {
    const agoraMs = Date.now();
    const versao = this.db.prepare('SELECT total_changes() n').get().n;
    if (this._verif && this._verif.versao === versao && agoraMs - this._verif.t < 60e3) return { ...this._verif.v };
    const v = this._verificarAuditoria();
    this._verif = { t: agoraMs, versao, v };
    return { ...v };
  }

  _verificarAuditoria() {
    let ant = '0'.repeat(64);
    const linhas = this.db.prepare('SELECT * FROM auditoria ORDER BY seq').all();
    const legado = this.legadoAuditoria();
    if (legado === null) return { integra: false, quebra_em: 0, motivo: 'marco de selagem ausente ou adulterado' };
    let selados = 0;
    for (const l of linhas) {
      const h = cripto.sha256([ant, l.quando, l.ator, l.acao, l.alvo || '', l.detalhe || ''].join('|'));
      if (l.hash_ant !== ant || l.hash !== h) return { integra: false, quebra_em: l.seq };
      // Só os registros anteriores à selagem (versão 1.4) podem não ter selo.
      if (l.seq > legado || l.selo) {
        if (!l.selo || !cripto.igualSeguro(l.selo, cripto.hmac(this.chaveSelo, l.hash))) return { integra: false, quebra_em: l.seq };
        selados++;
      }
      ant = l.hash;
    }
    return { integra: true, registros: linhas.length, selados };
  }

  listarAuditoria(limite = 200) {
    return this.db.prepare('SELECT * FROM auditoria ORDER BY seq DESC LIMIT ?').all(limite);
  }

  /** Números agregados para o relatório de conformidade LGPD (nenhum dado pessoal). */
  relatorioLgpd(referencia = new Date()) {
    const ref = referencia.toISOString();
    const todos = (sql, ...a) => this.db.prepare(sql).all(...a);
    const n = (sql, ...a) => this.db.prepare(sql).get(...a).n;
    const sol = todos('SELECT direito, estado, criado, prazo, concluido FROM solicitacoes_titular');
    const concluidas = sol.filter((s) => s.concluido);
    const noPrazo = concluidas.filter((s) => s.concluido <= s.prazo).length;
    const diasMedios = concluidas.length
      ? concluidas.reduce((t, s) => t + (Date.parse(s.concluido) - Date.parse(s.criado)) / DIAS, 0) / concluidas.length
      : null;
    const porDireito = {};
    for (const k of Object.keys(DIREITOS)) porDireito[k] = { total: 0, abertas: 0, atendidas: 0, negadas: 0 };
    for (const s of sol) {
      const d = (porDireito[s.direito] ||= { total: 0, abertas: 0, atendidas: 0, negadas: 0 });
      d.total++;
      if (!s.concluido) d.abertas++;
      else if (s.estado === 'atendida') d.atendidas++;
      else if (s.estado === 'negada') d.negadas++;
    }
    const expurgos = todos("SELECT detalhe FROM auditoria WHERE acao = 'retencao.expurgo'")
      .reduce((t, l) => t + (Number(String(l.detalhe || '').match(/^(\d+)/)?.[1]) || 0), 0);
    const contatos = {};
    for (const r of todos('SELECT finalidade, COUNT(*) n FROM contatos GROUP BY finalidade')) contatos[r.finalidade] = r.n;
    return {
      gerado: ref,
      solicitacoes: {
        total: sol.length,
        abertas: sol.filter((s) => !s.concluido).length,
        vencidas: sol.filter((s) => !s.concluido && s.prazo < ref).length,
        concluidas: concluidas.length,
        concluidas_no_prazo: noPrazo,
        dias_medios_resposta: diasMedios === null ? null : Math.round(diasMedios * 10) / 10,
        por_direito: porDireito,
      },
      contatos: {
        guardados: n('SELECT COUNT(*) n FROM contatos'),
        por_finalidade: contatos,
        vencidos_retidos: n('SELECT COUNT(*) n FROM contatos WHERE expira <= ?', ref),
        eliminados_por_prazo: expurgos,
        leituras_por_curadores: n("SELECT COUNT(*) n FROM auditoria WHERE acao = 'contato.acesso'"),
      },
      contribuicoes: {
        pendentes: n("SELECT COUNT(*) n FROM contribuicoes WHERE estado = 'pendente'"),
        aprovadas: n("SELECT COUNT(*) n FROM contribuicoes WHERE estado = 'aprovada'"),
        recusadas: n("SELECT COUNT(*) n FROM contribuicoes WHERE estado = 'recusada'"),
      },
      incidentes: {
        comunicados: n("SELECT COUNT(*) n FROM chamados WHERE categoria = 'incidente'"),
        em_aberto: n("SELECT COUNT(*) n FROM chamados WHERE categoria = 'incidente' AND estado != 'resolvido'"),
      },
      auditoria: { ...this.verificarAuditoria(), logins_falhos: n("SELECT COUNT(*) n FROM auditoria WHERE acao = 'login.falha'") },
    };
  }

  estatisticas() {
    const n = (sql, ...a) => this.db.prepare(sql).get(...a).n;
    const out = {};
    for (const c of COLECOES) out[c] = n('SELECT COUNT(*) n FROM registros WHERE colecao = ?', c);
    out.contribuicoes_pendentes = n("SELECT COUNT(*) n FROM contribuicoes WHERE estado = 'pendente'");
    out.chamados_abertos = n("SELECT COUNT(*) n FROM chamados WHERE estado != 'resolvido'");
    out.solicitacoes_titular_abertas = n("SELECT COUNT(*) n FROM solicitacoes_titular WHERE concluido IS NULL");
    out.contatos_guardados = n('SELECT COUNT(*) n FROM contatos');
    return out;
  }
}

module.exports = { Repositorio, DIREITOS, VERSAO_CIENCIA, RETENCAO_DIAS, PRAZO_TITULAR_DIAS };
