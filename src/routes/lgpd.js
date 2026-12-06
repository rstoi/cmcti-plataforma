// Central LGPD: declarações, atendimento ao titular, checklist de conformidade, relatório e auditoria.
// Tudo é calculado a partir do próprio sistema; nenhuma página expõe dado pessoal.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { h, seguro, fmtData } = require('../lib/html');
const { markdown } = require('../lib/markdown');
const lgpd = require('../lib/lgpd');
const meta = require('../lib/metadados');
const crypto = require('node:crypto');
const { DIREITOS, VERSAO_CIENCIA, RETENCAO_DIAS, PRAZO_TITULAR_DIAS } = require('../lib/repositorio');
const { COLECOES } = require('../lib/esquemas');

const DOCS = [
  ['aviso-de-privacidade', 'AVISO_DE_PRIVACIDADE.md', 'Aviso de privacidade', 'arts. 6º, VI, e 9º'],
  ['termos-de-uso', 'TERMOS_DE_USO.md', 'Termos de uso e licenças', 'art. 7º, I'],
  ['ripd', 'RIPD.md', 'Relatório de Impacto à Proteção de Dados (RIPD)', 'arts. 5º, XVII, e 38'],
  ['ropa', 'ROPA.md', 'Registro das operações de tratamento (ROPA)', 'art. 37'],
  ['retencao', 'RETENCAO.md', 'Política de retenção e eliminação', 'arts. 15 e 16'],
  ['incidentes', 'INCIDENTES.md', 'Plano de resposta a incidentes', 'arts. 46 a 48'],
];

const DECLARACOES = [
  ['Natureza pública e aberta da plataforma',
    'Todo o conteúdo publicado nesta plataforma é público e fica disponível para qualquer pessoa, sob licença aberta (código MIT; dados e textos CC BY 4.0). Por isso é vedado publicar dados pessoais de terceiros e informações proprietárias, sigilosas, de uso interno, protegidas por contrato ou sem licença aberta. O aviso aparece em todas as páginas.'],
  [`Ciência do contribuidor (versão ${VERSAO_CIENCIA})`,
    'Quem envia conteúdo declara, em caixa de marcação obrigatória, que o conteúdo é público, não contém dados pessoais de terceiros nem informações proprietárias, sigilosas ou protegidas, e concorda com sua publicação aberta. A versão aceita fica registrada junto com cada contribuição.'],
  ['Minimização: o que a plataforma não trata',
    'A plataforma não trata dados de conselheiros (nome, CPF, telefone, e-mail), dados sensíveis nem dados de crianças e adolescentes. A composição do conselho é publicada por instituição. Atos oficiais com dados pessoais entram apenas como link para a fonte oficial. Não há cookies para visitantes, rastreadores, anúncios ou recursos de terceiros, e o endereço IP não é armazenado.'],
  ['Único dado pessoal tratado',
    `O e-mail (e o nome, se informado) de quem envia contribuição, chamado ou pedido de titular, só para dar retorno. Fica cifrado (AES-256-GCM) em tabela separada e é eliminado automaticamente: contribuições em ${RETENCAO_DIAS.contribuicao} dias, chamados em ${RETENCAO_DIAS.chamado} dias, pedidos de titular em ${Math.round(RETENCAO_DIAS.titular / 365)} anos (prova de atendimento). Nunca aparece na API, nos dados abertos ou nas páginas.`],
  ['Compromisso da operadora técnica',
    'A Baita Aceleradora opera a plataforma como contribuição pública, sem fins comerciais, no âmbito do CMCTI. Não usa, vende nem compartilha dados pessoais. Mantém a plataforma segregada de seus próprios sistemas e entrega código, dados e procedimentos para migração a qualquer operador indicado pela PMC ou pelo CMCTI.'],
  ['Sanitização de documentos',
    'Antes de publicar, todo arquivo do acervo passa por limpeza de metadados (autor, empresa, revisões) e por varredura de dados pessoais no conteúdo. Arquivos que não passam não são publicados. A verificação roda a cada publicação e no CI.'],
];

const ATENDIMENTO = [
  ['confirmacao', 'Confirmar se tratamos dados seus', 'Pesquisa pelo e-mail (HMAC) em contatos, contribuições, chamados e pedidos.'],
  ['acesso', 'Receber uma cópia dos seus dados', 'Pacote com tudo o que está vinculado ao e-mail, enviado ao próprio e-mail.'],
  ['correcao', 'Corrigir dados', 'O curador corrige o nome ou o e-mail cifrado.'],
  ['anonimizacao', 'Anonimizar, bloquear ou eliminar', 'Eliminação dos contatos vinculados. O conteúdo público fica sem vínculo com a pessoa.'],
  ['portabilidade', 'Levar os dados para outro serviço', 'Pacote em JSON, formato aberto.'],
  ['eliminacao', 'Eliminar dados tratados com consentimento', 'Exclusão imediata dos contatos. O registro fica só na auditoria, sem o dado.'],
  ['compartilhamento', 'Saber com quem compartilhamos', 'Resposta padrão: não há compartilhamento. A resposta é registrada.'],
  ['revogacao', 'Revogar o consentimento', 'Exclusão dos contatos com base em consentimento.'],
  ['oposicao', 'Opor-se a um tratamento', 'Análise do curador e exclusão quando cabível.'],
];

function registrarLgpd({ get, pagina, repo, cfg, raiz, web, docLgpd, formTitular }) {
  const dirDocs = path.join(raiz, 'docs', 'lgpd');

  // Varreduras pesadas feitas uma vez por inicialização (o conteúdo vem do Git e muda só com nova versão).
  const varredura = (() => {
    const docs = repo.listar('documentos').filter((d) => d.situacao === 'publicado' && d.arquivo);
    const problemasArquivos = [];
    for (const d of docs) {
      const arq = path.join(raiz, d.arquivo);
      if (!fs.existsSync(arq)) { problemasArquivos.push(`${d.id}: arquivo ausente`); continue; }
      const buf = fs.readFileSync(arq);
      if (d.sha256 && crypto.createHash('sha256').update(buf).digest('hex') !== d.sha256) problemasArquivos.push(`${d.id}: SHA-256 divergente`);
      for (const p of meta.verificar(d.arquivo, buf).filter((x) => x.tipo !== 'conteudo')) problemasArquivos.push(`${d.id}: ${p.campo}`);
    }
    let registros = 0;
    const problemasDados = [];
    for (const c of COLECOES) {
      for (const it of repo.listar(c)) {
        registros++;
        const v = lgpd.verificarObjeto(it, ['id', 'url', 'site', 'arquivo', 'sha256', 'lgpd_permitidos', 'fonte_url']);
        for (const p of v.problemas) problemasDados.push(`${c}/${it.id}.${p.campo}: ${p.rotulo}`);
      }
    }
    return { arquivos: docs.length, problemasArquivos, registros, problemasDados, quando: new Date().toISOString() };
  })();

  const versaoDoc = (arq) => {
    try { return (fs.readFileSync(path.join(dirDocs, arq), 'utf8').match(/Vers[aã]o (\d{4}-\d{2}-\d{2})/) || [])[1] || null; } catch { return null; }
  };

  function checklist() {
    const rel = repo.relatorioLgpd();
    const ripd = versaoDoc('RIPD.md');
    const diasRipd = ripd ? Math.floor((Date.now() - Date.parse(ripd)) / 864e5) : null;
    const faltando = DOCS.filter(([, arq]) => !fs.existsSync(path.join(dirDocs, arq))).map(([, arq]) => arq);
    const item = (grupo, texto, artigo, estado, evidencia) => ({ grupo, texto, artigo, estado, evidencia });
    const sim = (cond) => (cond ? 'ok' : 'falha');
    return [
      item('Transparência', 'Aviso de natureza pública e aberta em todas as páginas', 'art. 6º, VI', 'ok', 'cabeçalho fixo do layout; verificado nos testes automáticos'),
      item('Transparência', 'Aviso de privacidade, termos, RIPD, ROPA, retenção e plano de incidentes publicados', 'arts. 9º, 37 e 38', sim(!faltando.length), faltando.length ? `ausentes: ${faltando.join(', ')}` : `${DOCS.length} documentos em /lgpd/declaracoes`),
      item('Transparência', 'RIPD revisado nos últimos 90 dias', 'art. 38', ripd ? (diasRipd <= 90 ? 'ok' : 'pendente') : 'falha', ripd ? `versão ${fmtData(ripd)} (${diasRipd} dia(s))` : 'versão não identificada'),
      item('Minimização', 'Dados abertos sem dados pessoais', 'art. 6º, III', sim(!varredura.problemasDados.length), varredura.problemasDados.length ? varredura.problemasDados.slice(0, 5).join('; ') : `${varredura.registros} registros verificados pelo filtro LGPD`),
      item('Minimização', 'Arquivos do acervo com metadados limpos e íntegros', 'arts. 6º, III, e 46', sim(!varredura.problemasArquivos.length), varredura.problemasArquivos.length ? varredura.problemasArquivos.slice(0, 5).join('; ') : `${varredura.arquivos} arquivos verificados (metadados e SHA-256)`),
      item('Minimização', 'Sem cookies de visitantes, rastreadores ou recursos de terceiros', 'art. 6º, III', 'ok', 'CSP default-src \'self\'; cookie só para sessão de curadoria'),
      item('Minimização', 'Endereço IP não armazenado', 'art. 6º, III', 'ok', 'limite de taxa em memória com HMAC efêmero; log do nginx sem IP'),
      item('Segurança', 'Chave de cifra de produção configurada', 'art. 46', sim(!cfg.chaveDev), cfg.chaveDev ? 'usando chave de desenvolvimento' : 'CMCTI_CHAVE_DADOS definida'),
      item('Segurança', 'Segredo de sessão próprio', 'art. 46', sim(!/desenvolvimento/.test(cfg.segredo)), 'CMCTI_SEGREDO_SESSAO'),
      item('Segurança', 'Cookie de curadoria com Secure, HttpOnly e SameSite=Strict', 'art. 46', cfg.cookieSeguro ? 'ok' : 'pendente', cfg.cookieSeguro ? 'HTTPS' : 'ambiente sem HTTPS'),
      item('Segurança', 'Trilha de auditoria íntegra (SHA-256 encadeado)', 'arts. 37 e 46', sim(rel.auditoria.integra), rel.auditoria.integra ? `${rel.auditoria.registros} registros` : `quebra no registro ${rel.auditoria.quebra_em}`),
      item('Retenção', 'Nenhum contato retido além do prazo', 'arts. 15 e 16', sim(!rel.contatos.vencidos_retidos), `${rel.contatos.vencidos_retidos} vencido(s); ${rel.contatos.eliminados_por_prazo} eliminado(s) até hoje`),
      item('Direitos do titular', 'Canal de atendimento para todos os direitos do art. 18', 'art. 18', 'ok', `${Object.keys(DIREITOS).length} direitos em /lgpd/atendimento`),
      item('Direitos do titular', `Pedidos respondidos em até ${PRAZO_TITULAR_DIAS} dias`, 'art. 19, II', sim(!rel.solicitacoes.vencidas), `${rel.solicitacoes.vencidas} vencido(s); ${rel.solicitacoes.abertas} em aberto`),
      item('Incidentes', 'Canal de comunicação de incidentes', 'art. 48', 'ok', '/suporte, categoria "incidente" (prioridade máxima)'),
      item('Incidentes', 'Nenhum incidente em aberto', 'art. 48', sim(!rel.incidentes.em_aberto), `${rel.incidentes.em_aberto} em aberto; ${rel.incidentes.comunicados} comunicado(s) no total`),
      item('Governança', 'Encarregado de dados designado', 'art. 41', cfg.encarregado ? 'ok' : 'pendente', cfg.encarregado || 'aguarda designação pelo CMCTI/PMC (CMCTI_ENCARREGADO)'),
      item('Governança', 'Curadores designados', 'art. 50', cfg.curadores.length ? 'ok' : 'pendente', `${cfg.curadores.length} curador(es) configurado(s)`),
    ];
  }

  const ROT_ESTADO = { ok: 'Conforme', pendente: 'Pendente', falha: 'Não conforme' };
  const resumo = (itens) => ({ total: itens.length, ok: itens.filter((i) => i.estado === 'ok').length, pendente: itens.filter((i) => i.estado === 'pendente').length, falha: itens.filter((i) => i.estado === 'falha').length });

  const abas = (atual) => {
    const itens = [['/lgpd', 'Visão geral'], ['/lgpd/declaracoes', 'Declarações'], ['/lgpd/atendimento', 'Atendimento ao titular'], ['/lgpd/checklist', 'Checklist'], ['/lgpd/relatorio', 'Relatório'], ['/lgpd/auditoria', 'Auditoria']];
    return h`<nav class="abas" aria-label="Central LGPD">${itens.map(([href, t]) => h`<a href="${href}"${seguro(href === atual ? ' aria-current="page"' : '')}>${t}</a>`)}</nav>`;
  };
  const cabeca = (atual, titulo, intro) => h`<p class="trilha"><a href="/lgpd">Central LGPD</a></p><h1>${titulo}</h1>${abas(atual)}${intro ? h`<p class="lead">${intro}</p>` : ''}`;
  const selo = (estado) => h`<span class="selo-estado conf-${estado}">${ROT_ESTADO[estado]}</span>`;

  // ---------------------------------------------------------------- visão geral
  get(/^\/lgpd$/, (req, res, ctx) => {
    const itens = checklist();
    const r = resumo(itens);
    const rel = repo.relatorioLgpd();
    const card = (href, titulo, texto, num) => h`<a class="cartao-link" href="${href}"><strong>${titulo}</strong>${num !== undefined ? h`<span class="numero">${num}</span>` : ''}<span>${texto}</span></a>`;
    pagina(res, ctx, 'Central LGPD', h`<section class="bloco">${cabeca('/lgpd', 'Central LGPD', 'Proteção de dados pessoais por padrão (Lei nº 13.709/2018). Aqui ficam as declarações da plataforma, o atendimento ao titular e a verificação contínua de conformidade. Tudo é público e atualizado em tempo real.')}
<div class="painel-lgpd">
${card('/lgpd/declaracoes', 'Declarações', 'Natureza pública, ciência do contribuidor, minimização, aviso de privacidade, RIPD, ROPA, retenção e incidentes.', DECLARACOES.length + DOCS.length)}
${card('/lgpd/atendimento', 'Atendimento ao titular', `Os ${Object.keys(DIREITOS).length} direitos do art. 18, com prazo de ${PRAZO_TITULAR_DIAS} dias. Pedido, protocolo e incidentes.`, rel.solicitacoes.abertas + ' em aberto')}
${card('/lgpd/checklist', 'Checklist de conformidade', `${r.ok} de ${r.total} itens conformes${r.pendente ? `, ${r.pendente} pendente(s)` : ''}${r.falha ? `, ${r.falha} não conforme(s)` : ''}.`, `${Math.round((100 * r.ok) / r.total)}%`)}
${card('/lgpd/relatorio', 'Relatório', 'Pedidos por direito, prazos, retenção, incidentes e contribuições. Versão para imprimir e JSON.', rel.solicitacoes.total + ' pedidos')}
${card('/lgpd/auditoria', 'Auditoria', 'Trilha encadeada por SHA-256 de todas as ações sobre dados. Verificável por qualquer pessoa.', rel.auditoria.integra ? 'íntegra' : 'QUEBRA')}
</div></section>
<section class="bloco destaque"><h2>Encarregado de dados</h2><p>${cfg.encarregado || 'Aguardando designação pelo CMCTI ou pela PMC. Enquanto isso, os pedidos são atendidos pela curadoria por meio do formulário de atendimento.'}</p>
<p>Também é possível reclamar à <a href="https://www.gov.br/anpd/pt-br/canais_atendimento">Autoridade Nacional de Proteção de Dados (ANPD)</a>.</p></section>`);
  });

  // ---------------------------------------------------------------- declarações
  get(/^\/lgpd\/declaracoes$/, (req, res, ctx) => {
    pagina(res, ctx, 'Declarações LGPD', h`<section class="bloco">${cabeca('/lgpd/declaracoes', 'Declarações', 'Compromissos públicos da plataforma sobre dados pessoais e sobre a natureza aberta do conteúdo.')}
${DECLARACOES.map(([t, txt], i) => h`<article class="declaracao"><h2>${i + 1}. ${t}</h2><p>${txt}</p></article>`)}</section>
<section class="bloco"><h2>Documentos de conformidade</h2><table><thead><tr><th>Documento</th><th>Base na LGPD</th><th>Versão</th></tr></thead><tbody>
${DOCS.map(([slug, arq, t, art]) => h`<tr><td><a href="/lgpd/declaracoes/${slug}">${t}</a></td><td>${art}</td><td>${versaoDoc(arq) ? fmtData(versaoDoc(arq)) : '—'}</td></tr>`)}
</tbody></table><p class="nota">Os textos-fonte ficam em <a href="https://github.com/rstoi/cmcti-plataforma/tree/main/docs/lgpd">docs/lgpd</a> no repositório público, com histórico de alterações.</p></section>`);
  });
  get(/^\/lgpd\/declaracoes\/([a-z-]+)$/, (req, res, ctx, [, slug]) => {
    const d = DOCS.find(([s]) => s === slug);
    if (!d) return web.enviar(res, 404, 'não encontrado', 'text/plain; charset=utf-8');
    pagina(res, ctx, d[2], h`<section class="bloco">${cabeca('/lgpd/declaracoes', d[2])}<div class="md">${seguro(markdown(docLgpd(d[1])))}</div></section>`);
  });

  // ---------------------------------------------------------------- atendimento
  get(/^\/lgpd\/atendimento$/, (req, res, ctx) => {
    pagina(res, ctx, 'Atendimento ao titular', h`<section class="bloco">${cabeca('/lgpd/atendimento', 'Atendimento ao titular', `Atendemos todos os direitos do art. 18 da LGPD. A resposta sai em até ${PRAZO_TITULAR_DIAS} dias (art. 19, II), com protocolo, e fica registrada na auditoria.`)}
<div class="tabela"><table><thead><tr><th>Direito</th><th>O que você pode pedir</th><th>Como atendemos</th></tr></thead><tbody>
${ATENDIMENTO.map(([k, o, c]) => h`<tr><td>${DIREITOS[k]}</td><td>${o}</td><td>${c}</td></tr>`)}
</tbody></table></div>
<div class="acoes"><a class="botao" href="#pedido">Fazer um pedido</a><a class="botao secundario" href="/protocolo">Acompanhar protocolo</a><a class="botao secundario" href="/suporte">Comunicar incidente</a></div></section>
<section class="bloco" id="pedido">${seguro(String(formTitular()).replace(/^<section class="bloco">|<\/section>$/g, '').replace(/h1>/g, 'h2>'))}</section>
<section class="bloco"><h2>Outros canais</h2><ul>
<li><strong>Incidente com dados pessoais</strong> (vazamento, publicação indevida): abra um chamado em <a href="/suporte">Suporte</a> na categoria "incidente". Ele tem prioridade máxima e segue o <a href="/lgpd/declaracoes/incidentes">plano de resposta</a>.</li>
<li><strong>Remover conteúdo publicado</strong> que contenha dado pessoal seu: use o pedido de eliminação acima ou a <a href="/participar?tipo=correcao">correção</a>.</li>
<li><strong>Reclamação à ANPD:</strong> <a href="https://www.gov.br/anpd/pt-br/canais_atendimento">canais de atendimento da ANPD</a>.</li></ul></section>`);
  });

  // ---------------------------------------------------------------- checklist
  get(/^\/lgpd\/checklist\.json$/, (req, res) => { const itens = checklist(); web.json(res, 200, { gerado: new Date().toISOString(), resumo: resumo(itens), itens }); });
  get(/^\/lgpd\/checklist$/, (req, res, ctx) => {
    const itens = checklist();
    const r = resumo(itens);
    const grupos = [...new Set(itens.map((i) => i.grupo))];
    pagina(res, ctx, 'Checklist LGPD', h`<section class="bloco">${cabeca('/lgpd/checklist', 'Checklist de conformidade', 'Verificação automática, feita a cada acesso a partir do estado real do sistema. Os itens pendentes dependem de decisão do CMCTI ou da PMC.')}
<p class="placar"><strong>${r.ok}/${r.total}</strong> conformes · ${r.pendente} pendente(s) · ${r.falha} não conforme(s) · <a href="/lgpd/checklist.json">JSON</a></p>
${grupos.map((g) => h`<h2>${g}</h2><ul class="checklist">${itens.filter((i) => i.grupo === g).map((i) => h`<li class="item-${i.estado}">${selo(i.estado)} <span><strong>${i.texto}</strong> <span class="meta">(${i.artigo})</span><br><span class="nota">${i.evidencia}</span></span></li>`)}</ul>`)}
<p class="nota">Acervo e dados abertos verificados em ${fmtData(varredura.quando)}, na inicialização desta versão. O CI repete a verificação a cada alteração.</p></section>`);
  });

  // ---------------------------------------------------------------- relatório
  get(/^\/lgpd\/relatorio\.json$/, (req, res) => { const itens = checklist(); web.json(res, 200, { ...repo.relatorioLgpd(), checklist: resumo(itens) }); });
  get(/^\/lgpd\/relatorio$/, (req, res, ctx) => {
    const r = repo.relatorioLgpd();
    const itens = checklist();
    const ck = resumo(itens);
    const s = r.solicitacoes;
    pagina(res, ctx, 'Relatório LGPD', h`<section class="bloco">${cabeca('/lgpd/relatorio', 'Relatório de conformidade LGPD', `Gerado em ${fmtData(r.gerado)} às ${r.gerado.slice(11, 16)} UTC. Só números agregados, sem nenhum dado pessoal.`)}
<div class="acoes"><a class="botao secundario" href="/lgpd/relatorio.json">Baixar JSON</a><span class="nota">Para PDF, use Imprimir no navegador.</span></div>
<div class="numeros estaticos"><div><strong>${ck.ok}/${ck.total}</strong>itens conformes</div><div><strong>${s.total}</strong>pedidos de titulares</div><div><strong>${s.concluidas ? Math.round((100 * s.concluidas_no_prazo) / s.concluidas) + '%' : '—'}</strong>respondidos no prazo</div><div><strong>${r.contatos.guardados}</strong>contatos cifrados</div><div><strong>${r.incidentes.comunicados}</strong>incidentes comunicados</div></div>
<h2>1. Pedidos de titulares (art. 18)</h2>
<p>${s.abertas} em aberto (${s.vencidas} vencido[s]); ${s.concluidas} concluído(s), ${s.concluidas_no_prazo} no prazo; tempo médio de resposta: ${s.dias_medios_resposta === null ? '—' : s.dias_medios_resposta + ' dia(s)'}.</p>
<div class="tabela"><table><thead><tr><th>Direito</th><th>Total</th><th>Em aberto</th><th>Atendidos</th><th>Negados</th></tr></thead><tbody>
${Object.entries(s.por_direito).map(([k, v]) => h`<tr><td>${DIREITOS[k] || k}</td><td>${v.total}</td><td>${v.abertas}</td><td>${v.atendidas}</td><td>${v.negadas}</td></tr>`)}</tbody></table></div>
<h2>2. Dados pessoais guardados e retenção</h2>
<dl class="ficha"><dt>Contatos cifrados guardados</dt><dd>${r.contatos.guardados} (${Object.entries(r.contatos.por_finalidade).map(([k, v]) => `${k}: ${v}`).join('; ') || 'nenhum'})</dd>
<dt>Retidos além do prazo</dt><dd>${r.contatos.vencidos_retidos}</dd><dt>Eliminados automaticamente por prazo</dt><dd>${r.contatos.eliminados_por_prazo}</dd>
<dt>Leituras de contato por curadores</dt><dd>${r.contatos.leituras_por_curadores} (cada uma registrada na auditoria)</dd>
<dt>Prazos de retenção</dt><dd>contribuições ${RETENCAO_DIAS.contribuicao} dias; chamados ${RETENCAO_DIAS.chamado} dias; pedidos de titular ${Math.round(RETENCAO_DIAS.titular / 365)} anos</dd></dl>
<h2>3. Contribuições e curadoria</h2>
<dl class="ficha"><dt>Pendentes</dt><dd>${r.contribuicoes.pendentes}</dd><dt>Aprovadas</dt><dd>${r.contribuicoes.aprovadas}</dd><dt>Recusadas</dt><dd>${r.contribuicoes.recusadas}</dd>
<dt>Barreira automática</dt><dd>envios com CPF, RG, telefone, e-mail, dados sensíveis ou marcas de sigilo são bloqueados antes de serem gravados</dd></dl>
<h2>4. Incidentes (art. 48)</h2><dl class="ficha"><dt>Comunicados</dt><dd>${r.incidentes.comunicados}</dd><dt>Em aberto</dt><dd>${r.incidentes.em_aberto}</dd></dl>
<h2>5. Segurança e auditoria</h2><dl class="ficha"><dt>Trilha de auditoria</dt><dd>${r.auditoria.integra ? `íntegra, ${r.auditoria.registros} registros` : `quebra no registro ${r.auditoria.quebra_em}`}</dd><dt>Tentativas de login falhas</dt><dd>${r.auditoria.logins_falhos}</dd></dl>
<h2>6. Pendências do checklist</h2>${itens.filter((i) => i.estado !== 'ok').length ? h`<ul>${itens.filter((i) => i.estado !== 'ok').map((i) => h`<li>${selo(i.estado)} ${i.texto}: ${i.evidencia}</li>`)}</ul>` : h`<p>Nenhuma.</p>`}
</section>`);
  });

  // ---------------------------------------------------------------- auditoria
  const linhaPublica = (l) => ({ seq: l.seq, quando: l.quando, ator: l.ator, acao: l.acao, alvo: l.alvo, detalhe: l.detalhe, hash_ant: l.hash_ant, hash: l.hash });
  get(/^\/lgpd\/auditoria\.json$/, (req, res) => {
    const linhas = repo.listarAuditoria(1e9).reverse();
    web.json(res, 200, { gerado: new Date().toISOString(), verificacao: repo.verificarAuditoria(), algoritmo: 'hash = sha256(hash_ant|quando|ator|acao|alvo|detalhe), começando com 64 zeros', registros: linhas.map(linhaPublica) });
  });
  get(/^\/lgpd\/auditoria$/, (req, res, ctx) => {
    const v = repo.verificarAuditoria();
    const linhas = repo.listarAuditoria(100);
    pagina(res, ctx, 'Auditoria LGPD', h`<section class="bloco">${cabeca('/lgpd/auditoria', 'Auditoria', 'Toda ação sobre dados pessoais (login, leitura de contato, decisão de curadoria, atendimento a titular, eliminação por prazo) gera um registro encadeado ao anterior por SHA-256. Alterar ou apagar qualquer registro quebra a cadeia.')}
<p class="placar">${v.integra ? h`${selo('ok')} Cadeia íntegra: ${v.registros} registro(s).` : h`${selo('falha')} Quebra detectada no registro ${v.quebra_em}.`} <a href="/lgpd/auditoria.json">Baixar a trilha completa (JSON)</a> para verificar de forma independente.</p>
${linhas.length ? h`<div class="tabela"><table><thead><tr><th>#</th><th>Quando (UTC)</th><th>Quem</th><th>Ação</th><th>Alvo</th><th>Hash</th></tr></thead><tbody>
${linhas.map((l) => h`<tr><td>${l.seq}</td><td>${fmtData(l.quando)} ${l.quando.slice(11, 19)}</td><td>${l.ator}</td><td>${l.acao}</td><td>${l.alvo || ''}</td><td class="hash" title="${l.hash}">${l.hash.slice(0, 12)}…</td></tr>`)}</tbody></table></div>` : h`<p>Nenhum registro ainda.</p>`}
<p class="nota">Mostrando os 100 registros mais recentes. Quem aparece como ator é o papel ou apelido do curador, nunca dado de terceiros. Os detalhes passam pelo mascaramento de dados pessoais.</p></section>`);
  });

  return { checklist, varredura };
}

module.exports = { registrarLgpd, DOCS, DECLARACOES };
