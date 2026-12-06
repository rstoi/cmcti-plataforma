# Histórico de versões

## 1.3.1 — 06/12/2026 · Teste completo de navegação
- **Verificado:** 178 endereços e 112 páginas, todos os itens de menu (desktop e celular, com e sem JavaScript), rodapé, trilhas, abas e seções expansíveis, todas as opções de cada filtro, a busca, o teclado, todos os formulários de envio (válidos, vazios, com dado pessoal e com armadilha anti-robô), a consulta de protocolo e a curadoria. Total de 749 verificações, sem erro de console nem de CSP.
- **Corrigido:** Privacidade e Termos ganharam título principal (h1); o filtro da Memória mantém o termo como foi digitado; a consulta de protocolo mostra o número consultado; arquivos estáticos não contam mais no limite de requisições, que bloqueava quem navegava rápido.

## 1.3.0 — 06/12/2026 · Identidade visual unificada
- **Visual:** sistema único baseado no azul-noite e no azul do logotipo do CMCTI. Saíram a faixa tricolor, a barra azul separada do menu, o aviso laranja, o degradê quadriculado e as cores de destaque concorrentes.
- **Topo:** uma faixa só, com a assinatura do CMCTI (versão transparente, sem caixa preta), o nome do conselho, a busca e o menu. A assinatura da Prefeitura fica no rodapé.
- **Componentes:** botões, etiquetas de situação, cartões, quadro de encaminhamentos, abas e formulários seguem a mesma linguagem (tons suaves com texto escuro), nos temas claro e escuro.
- **Tipografia:** uma família só (fontes do sistema), sem dependência de fontes externas.

## 1.2.0 — 06/12/2026 · Revisão visual, responsividade, busca e levantamento dos projetos
- **Conteúdo:** levantamento dos projetos nos grupos institucionais (docs/PROJETOS-LEVANTAMENTO.md). Os 15 projetos ganharam objetivo e indicadores do eixo e marcos; o Campinas CT&I Experience ganhou o plano de entregas até jun/2027; o Programa ELI ganhou 10 marcos. Novos: proposta do Escritório de Projetos, informe e encaminhamento da 91ª reunião e 5 eventos institucionais.
- **Fichas de projeto:** marcos, problema, público, recursos e indicadores em blocos recolhíveis.
- **Novo:** busca geral em `/busca` (reuniões, deliberações, propostas, documentos, projetos, agenda e ecossistema), com campo na página inicial e item no menu.
- **Celular:** menu recolhível (botão "Menu"; sem JavaScript o menu continua aberto) e cabeçalho compacto. O conteúdo agora começa na primeira tela.
- **Correção:** formulários de `/participar` estouravam a largura no celular (campos de data).
- **Correção:** filtros passavam da borda no celular; botões de filtro ganharam estilo.
- **Correção:** contraste AA dos botões no modo escuro.
- **Correção:** a classe `.selo` do logotipo conflitava com a etiqueta da memória institucional.
- **Correção:** títulos de 1 caractere geravam id inválido no envio de contribuições.
- **Acessibilidade:** `/documentacao` ganhou título principal (h1); indicadores em duas colunas no celular.

## 1.1.0 — 06/12/2026 · Gestão do conselho
- **Novo:** painel de indicadores (PDCA), com versão em JSON.
- **Novo:** deliberações, informes e encaminhamentos das atas da 83ª à 90ª reunião, com quadro por situação e atraso calculado pelo prazo.
- **Novo:** propostas ao conselho com fluxo de etapas, histórico e envio público em `/participar?tipo=proposta`.
- **Novo:** memória institucional (linha do tempo gerada a partir dos dados abertos).
- **Novo:** skill `cmcti-deliberacoes` (incluir, mudar situação, listar pendências para a pauta, avançar propostas).
- **Novo:** página de documentação com módulos, papéis e este histórico.
- **Melhoria:** as páginas de reunião mostram as deliberações estruturadas.
- **Melhoria:** os 15 projetos estratégicos foram alinhados ao lançamento do PECTI; Sandbox e Distrito ficaram como iniciativas acompanhadas.
- **Conteúdo:** plano de ação preliminar do ELI, avaliação detalhada do PBCTI 2023-2025 e ofício do CONECTA CPS 2026.

## 1.0.x — 05 e 06/12/2026 · Identidade visual e Central LGPD
- **Novo:** Central LGPD (declarações, atendimento ao titular, checklist, relatório, auditoria).
- **Novo:** identidade visual do CMCTI e da Prefeitura (assinatura SMDETI, paleta e tipografia do PECTI).
- **Novo:** importação de agendas públicas em iCal; integração do Campinas CT&I Experience.
- **Conteúdo:** PECTI 2026-2028 (lançamento), ata da 90ª reunião, convite da CIW 2026, busca ampliada (PMC, DOM, Sebrae, imprensa).
- **Correção:** nginx compartilhado, testes no Node 24 e falsos positivos do filtro LGPD.

## 1.0.0 — 05/12/2026 · Primeira versão
- Reuniões, documentos, PECTI e GTs, agenda, ecossistema, dados abertos, skills, participação com curadoria, suporte e LGPD estrutural (contatos cifrados, auditoria encadeada, retenção, limpeza de metadados).
