# Histórico de versões

## 1.7.1 — 07/12/2026 · Menos CPU e proteção das rotas pesadas
- **Proteção:** busca, `/perguntar` e API ganharam cota própria no nginx (3 req/s por IP, rajada de 15), além do limite das páginas. A sonda acusava que uma rajada de 100 buscas passava sem nenhum 429.
- **Menos CPU na VM compartilhada:** healthchecks do app e do agendador usam `wget`/`find` do busybox em vez de iniciar um `node` a cada teste; o do worker do WhatsApp passou para 5 min. A sonda de segurança do sentinela passou de diária para semanal (domingo, 04:30).

## 1.7.0 — 07/12/2026 · Agentes executando na nuvem
- **Agendador do squad na VM do Google Cloud** (`scripts/agentes-agendados.js`, serviço `agentes` em `deploy/compose.agentes.yml`). Roda, em horário de Brasília, as rotinas periódicas que antes dependiam de alguém disparar a skill:
  - diárias: saúde da plataforma e trilha de auditoria (06:00) e sonda de segurança em modo seguro (06:10), pelo agente sentinela; situação do ciclo da reunião (07:00) e encaminhamentos (07:05), pelo coordenador; prazos de chamados e de pedidos de titulares (07:10), pelo suporte;
  - semanal (segunda, 07:15): boletim de fomento, pelo agente de articulação;
  - mensal (dia 1, 07:30): relatório de situação, pelo agente de indicadores.
- Só leitura: o agendador não publica, não envia mensagens e não grava nos dados abertos. As entregas ficam em `deploy/dados/agentes/AAAA-MM-DD/` e o resumo em `situacao.json`, para o responsável humano revisar. Contêiner isolado na `cmcti_rede`, somente leitura, sem as chaves da plataforma e com o banco montado só leitura.
- `instalar.sh` sobe o agendador em toda atualização. Novos testes em `test/agendador.test.js`.

## 1.6.0 — 06/12/2026 · Squad de agentes completo
- **Todos os 26 agentes do squad ativos** (registro 2.0.0 em `skills/squad.json`).
- **Sete skills novas:**
  - `cmcti-ciclo-reuniao`: cronograma e situação do ciclo de cada reunião, de D-20 a D+30.
  - `cmcti-normas`: marco legal e regras de funcionamento com fonte. Quórum, votação, suplência e prazo de convocação ficam "a confirmar" até o regimento interno.
  - `cmcti-comunicacao`: nota pós-reunião, resumo em linguagem simples, resumo em inglês e boletim.
  - `cmcti-articulacao`: matriz PECTI × Programa ELI × políticas municipais, entregas do ELI que passam pelo CMCTI e boletim de fomento sem editais inventados.
  - `cmcti-briefing`: briefing do conselheiro e da Presidência.
  - `cmcti-onboarding`: guia do novo conselheiro e glossário.
  - `cmcti-assistente`: pacote de instruções de qualquer agente, gerado do registro.
- **Guardiões em toda entrega:** `src/lib/squad.js` passa os textos dos agentes pela verificação LGPD e de fontes. Entrega reprovada não sai. O verificador de fontes (`src/lib/fontes.js`) passou a ser compartilhado e só compara a data que vem logo depois da menção à reunião.
- **Assistente do cidadão em `/perguntar`:** responde só com dados abertos e link da fonte, recusa perguntas com dados pessoais sem ecoá-las e não guarda a pergunta (só uma contagem anônima). O menu ganhou "Agentes" e "Perguntar".
- **Avaliações:** 20 skills com casos de avaliação; novos testes em `test/squad.test.js`.

## 1.5.0 — 06/12/2026 · Squad de agentes (fase 1)
- **Proposta:** `docs/SQUAD-AGENTES.md` descreve o squad de agentes de IA para assessorar o CMCTI. São guardiões transversais, agentes organizacionais, assistentes por papel e uma camada pública. Cada agente tem nível de autonomia (0 a 3), responsável humano e vedações; a IA assessora e o conselho decide.
- **Registro do squad:** `skills/squad.json`, com 26 agentes (status ativo, parcial ou proposto) e as skills de cada um. Página pública `/agentes` e API `/api/v1/agentes.json`.
- **Nova skill `cmcti-fontes`:** verificador de fontes. Confere reuniões, datas, leis, decretos, portarias e identificadores citados num texto contra os dados abertos, aponta números sem fonte (`verificar`) e acha a fonte de um tema (`citar`).
- **Skills padronizadas:** todas as 13 têm casos de avaliação (`avaliacoes.json`, 39 casos) e histórico (`CHANGELOG.md`). `npm run avaliar` roda os casos numa cópia isolada; o CI roda a cada push. Os testes conferem a coerência do registro (skills existentes, autonomia, responsável).

## 1.4.0 — 06/12/2026 · Endurecimento de segurança
- **Corrigido (crítico):** uma única requisição com URL malformada derrubava o servidor. Agora toda requisição inválida recebe 400 e nenhuma falha encerra o processo.
- **Corrigido:**
  - JSON com tipos inesperados (`null`, arrays, objetos, `__proto__`) gerava erro 500. Todo corpo agora vira um objeto sem protótipo, só com campos de texto.
  - O cookie da curadoria continuava valendo depois de "Sair". Agora a sessão é revogada no servidor.
- **Sessão:**
  - com HTTPS, o cookie usa o prefixo `__Host-`;
  - cookies duplicados ou fora do formato são ignorados;
  - o login compara em tempo constante.
- **CSRF:** a origem é decidida por `Sec-Fetch-Site`, com `Origin` como reserva. Recusa outras origens, iframes em sandbox e subdomínios. Os formulários do Chrome com `Origin: null` continuam aceitos.
- **DDoS:**
  - no nginx: limites por IP para páginas, envios e login; teto de conexões; tempos curtos contra conexões lentas; só GET, HEAD e POST;
  - no servidor: verificação de conexões a cada 2 s e limites de cabeçalho;
  - na aplicação: microcache de páginas públicas, teto global de envios e das filas de curadoria, limitador que não zera sob inundação e que agrupa IPv6 por /64.
- **Falsificação:** trilha de auditoria selada com HMAC (quem obtém só o banco não consegue reescrevê-la). Protocolos com 40 bits aleatórios.
- **Cabeçalhos e TLS:** HSTS de 2 anos, cifras modernas, CSP ampliada, `X-Permitted-Cross-Domain-Policies`, `Origin-Agent-Cluster` e `no-store` em páginas com sessão.
- **Divulgação:** `/.well-known/security.txt` publicado.
- **Cadeia de suprimentos:**
  - actions do CI fixadas por SHA;
  - CodeQL e Dependabot;
  - imagem com pacotes atualizados e sem npm.
- **Testes:**
  - `test/seguranca.test.js` (13 testes);
  - `scripts/sondar-seguranca.js`, uma sonda de ataque com modo seguro para produção e modo completo para instâncias locais;
  - documentação em `docs/SEGURANCA.md`.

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
