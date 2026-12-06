// Assistente do cidadão (camada pública do squad de agentes): responde perguntas só com os dados
// abertos da plataforma, sempre com link para a fonte. Não usa IA externa, não guarda a pergunta
// (nem em log: o nginx e o servidor registram só o caminho, sem a query) e recusa perguntas com dados pessoais.
'use strict';
const { h } = require('../lib/html');
const F = require('../lib/fontes');
const lgpd = require('../lib/lgpd');

const COLECOES = ['reunioes', 'documentos', 'deliberacoes', 'projetos', 'propostas', 'gts', 'eventos', 'instituicoes'];
const EXEMPLOS = ['Quando é a próxima reunião?', 'O que é o Sandbox Regulatório?', 'Qual a situação do Programa ELI?', 'Onde está a ata da 89ª reunião?', 'Qual o quórum das reuniões?', 'Quais projetos tem o GT Talentos do Futuro?'];

function registrarCidadao({ get, pagina, repo }) {
  const contagem = { respondidas: 0, sem_fonte: 0, recusadas: 0 }; // só contagem anônima, em memória
  const dados = () => Object.fromEntries(COLECOES.map((c) => { try { return [c, repo.listar(c)]; } catch { return [c, []]; } }));

  function responder(q) {
    const d = dados();
    const n = F.normal(q);
    const hoje = new Date().toISOString().slice(0, 10);
    // intenções diretas, respondidas com dados estruturados
    if (/proxim[ao].*reuni|quando.*reuni|reuni.*quando/.test(n)) {
      const futuras = d.eventos.filter((e) => e.categoria === 'cmcti' && e.inicio.slice(0, 10) >= hoje).sort((a, b) => a.inicio.localeCompare(b.inicio));
      const ultima = d.reunioes.filter((r) => r.situacao === 'realizada').sort((a, b) => b.data.localeCompare(a.data))[0];
      if (futuras.length) return { direta: h`A próxima reunião do CMCTI na agenda é <strong>${futuras[0].titulo}</strong>, em ${F.dataBr(futuras[0].inicio.slice(0, 10))}.`, fontes: [{ rotulo: 'Evento', titulo: futuras[0].titulo, link: `/agenda#${futuras[0].id}` }] };
      return { direta: h`A próxima reunião ainda não foi publicada na agenda. A última foi a <strong>${ultima ? ultima.titulo : ''}</strong>, em ${ultima ? F.dataBr(ultima.data) : ''}. As reuniões ordinárias costumam ser mensais; a convocação sai no Diário Oficial do Município.`, fontes: ultima ? [{ rotulo: 'Reunião', titulo: ultima.titulo, link: `/reunioes/${ultima.id}` }, { rotulo: 'Agenda', titulo: 'Agenda do ecossistema', link: '/agenda' }] : [] };
    }
    if (/regimento|quorum|votacao|suplen/.test(n)) {
      return { direta: h`Regras como quórum, votação e suplência estão no <strong>regimento interno</strong>, que ainda não está publicado na plataforma: o pedido à Secretaria Executiva está registrado como encaminhamento. Não respondemos regras sem fonte.`, fontes: [{ rotulo: 'Encaminhamento', titulo: 'Disponibilizar as atas da 84ª e 85ª reuniões e o regimento interno', link: '/deliberacoes#e-acervo-atas' }, { rotulo: 'Documento', titulo: 'Lei Municipal nº 14.739/2013 (cria o CMCTI)', link: '/documentos/lei-14739-2013' }] };
    }
    const indice = F.indexar(d);
    const { termos, itens } = F.buscar(indice, q, { limite: 6, tolerante: true });
    return { termos, fontes: itens.map((i) => ({ rotulo: i.rotulo, titulo: i.titulo, link: i.link, data: i.data, trecho: F.trecho(i, termos) })) };
  }

  get(/^\/perguntar$/, (req, res, ctx) => {
    const q = (ctx.q.get('q') || '').trim().slice(0, 200);
    let corpo = '';
    let exibida = q; // pergunta recusada não é devolvida na página (nem no título nem no campo)
    if (q) {
      const v = lgpd.verificarTexto(q);
      if (!v.ok) {
        exibida = '';
        contagem.recusadas++;
        corpo = h`<div class="erro" role="alert"><p><strong>Não processamos esta pergunta</strong> porque ela parece conter dados pessoais (${v.pessoais.map((p) => p.rotulo).join(', ') || 'conteúdo sigiloso'}). Reformule sem CPF, telefone, e-mail ou endereço. Para tratar dados pessoais, use <a href="/privacidade/titular">Seus direitos (LGPD)</a>.</p></div>`;
      } else {
        const r = responder(q);
        if (r.direta || r.fontes.length) contagem.respondidas++; else contagem.sem_fonte++;
        corpo = h`<section class="resposta" aria-live="polite">
${r.direta ? h`<p class="lead">${r.direta}</p>` : r.fontes.length ? h`<p class="lead">Encontrei ${r.fontes.length} fonte(s) nos dados abertos sobre isso. Confira o trecho de cada uma:</p>` : h`<p class="lead">Não encontrei fonte nos dados abertos para essa pergunta, e por isso não vou responder. Tente outras palavras, use a <a href="/busca?q=${encodeURIComponent(q.slice(0, 100))}">busca</a> ou peça a informação em <a href="/participar?tipo=correcao">Participar</a>.</p>`}
${r.fontes.length ? h`<ol class="lista fontes-resposta">${r.fontes.map((f) => h`<li><span class="selo-estado">${f.rotulo}</span> <a href="${f.link}">${f.titulo}</a>${f.data ? h` <span class="meta">${F.dataBr(f.data)}</span>` : ''}${f.trecho ? h`<p class="meta">${f.trecho}</p>` : ''}</li>`)}</ol>` : ''}
</section>`;
      }
    }
    pagina(res, ctx, exibida ? `Pergunta: ${exibida.slice(0, 60)}` : 'Perguntar ao CMCTI', h`<section class="bloco"><h1>Pergunte sobre o CMCTI</h1>
<p>O assistente do cidadão responde só com o que está publicado nesta plataforma, sempre com o link da fonte. Se não houver fonte, ele não responde. Ele faz parte do <a href="/agentes#publica">squad de agentes</a> e não usa serviços externos de IA.</p>
<form class="busca" method="get" action="/perguntar" role="search"><label for="campo-pergunta" class="so-leitor">Sua pergunta</label><input id="campo-pergunta" type="search" name="q" value="${exibida}" maxlength="200" placeholder="Ex.: O que é o Sandbox Regulatório?"><button>Perguntar</button></form>
<p class="meta">Não escreva dados pessoais. A pergunta não é guardada: contamos só quantas foram respondidas.</p>
${corpo}
${q ? '' : h`<h2>Exemplos</h2><ul>${EXEMPLOS.map((e) => h`<li><a href="/perguntar?q=${encodeURIComponent(e)}">${e}</a></li>`)}</ul>`}
<p class="meta">Desde a última atualização do servidor: ${contagem.respondidas} pergunta(s) respondida(s) com fonte, ${contagem.sem_fonte} sem fonte, ${contagem.recusadas} recusada(s) por conter dados pessoais.</p></section>`);
  });

  return { contagem };
}

module.exports = { registrarCidadao };
