# Squad de agentes de IA do CMCTI

Proposta de um conjunto de agentes de IA para assessorar o funcionamento do Conselho Municipal de Ciência, Tecnologia e Inovação de Campinas (CMCTI). Cada agente é implementado como **skill aberta** (pasta `skills/<nome>/` com `SKILL.md`, scripts e casos de avaliação). Assim, qualquer modelo ou ferramenta compatível pode usá-lo, e o conselho pode melhorá-lo por pull request, como faz com os dados.

> Status: **squad completo implantado** (plataforma 1.7.0, registro 2.0.0). Os 26 agentes estão ativos e executam na nuvem (seção 12). O squad tem 20 skills com casos de avaliação, guardiões que revisam toda entrega, pacotes de instruções por papel e o assistente do cidadão em `/perguntar`. Continua sendo uma proposta para o GT Governança Eficaz levar ao Plenário (seção 9): o conselho decide se adota e como.

## 1. Princípios

1. **A IA assessora e o conselho decide.** Nenhum agente vota, delibera, aprova ata, fala em nome do conselho ou publica sem uma pessoa responsável pelo ato. As deliberações cabem ao Plenário e os atos administrativos à Secretaria Executiva.
2. **Dados públicos na memória compartilhada.** A memória comum do squad é o repositório aberto (`data/*.json`, `acervo/`, `docs/`). O que é pessoal ou interno fica com quem usa o assistente, no próprio ambiente, e não volta para a plataforma.
3. **LGPD como camada obrigatória.** Toda saída destinada à publicação passa pelo guardião LGPD (`cmcti-lgpd-verificador`). Pessoas aparecem pela função ou pela instituição, e o squad não faz perfil de conselheiros nem de cidadãos.
4. **Rastreabilidade.** Toda afirmação cita a fonte (ata, deliberação, documento do acervo), e todo ato publicado entra na trilha de auditoria selada.
5. **Abertura e portabilidade.** A licença é MIT para o código e CC BY 4.0 para os textos. Sem dependência de fornecedor: a skill descreve o *o quê* e o *como*, e o modelo de IA é trocável.
6. **Melhoria contínua.** Cada skill tem versão, casos de avaliação e registro de mudanças. Errou, vira caso de teste.

## 2. Atores atendidos (por papel)

| Ator | Quem é (por função) | Principais necessidades |
|---|---|---|
| **Plenário** | Conselheiros titulares e suplentes das 24 instituições representadas (poder público, ICTs e universidades, setor produtivo, sociedade civil) | Chegar preparado às reuniões, acompanhar encaminhamentos, levar e trazer a posição da instituição |
| **Diretoria Executiva** | Presidência, Vice-presidência e demais cargos eleitos | Conduzir a pauta, priorizar, acompanhar o PECTI, representar o conselho |
| **Secretaria Executiva** | Equipe da Prefeitura (SMDETI) que apoia o conselho | Convocar, redigir atas, guardar o acervo, controlar prazos, responder a pedidos |
| **Coordenações de GT** | Coordenadores dos 6 GTs (Engajamento e Pertencimento, Visibilidade Global, Talentos do Futuro, Governança Eficaz, Integração em Rede, Empreendedorismo Deeptech) | Plano de trabalho, projetos estratégicos, marcos, relatórios ao Plenário |
| **Membros de GT** | Conselheiros e convidados que atuam nos GTs | Tarefas, contexto do projeto, materiais de reunião |
| **Prefeitura (PMC)** | Secretarias que executam políticas de CT&I | Alinhar o PECTI às políticas municipais, ao Plano Diretor e ao Programa ELI |
| **Ecossistema** | ICTs, empresas, hubs, Campinas Innovation Week, Programa ELI | Agenda comum, visibilidade, oportunidades de cooperação |
| **Sociedade** | Cidadãos, imprensa, pesquisadores | Transparência, dados abertos, canal de participação |
| **Curadoria da plataforma** | Curadores designados | Triar contribuições com segurança jurídica |
| **Encarregado LGPD** | Função a designar | Atender titulares, avaliar riscos, registrar incidentes |
| **Operação técnica** | Responsável pela hospedagem | Manter a plataforma no ar, segura e migrável |

## 3. Arquitetura do squad

```
                        ┌──────────────────────────────┐
                        │  Coordenador do squad         │  roteia pedidos, monta o
                        │  (agente-secretario)          │  ciclo da reunião, cobra prazos
                        └──────────────┬───────────────┘
        ┌──────────────────────────────┼───────────────────────────────┐
  CAMADA ORGANIZACIONAL         CAMADA INDIVIDUAL               CAMADA PÚBLICA
  (funções do conselho)         (assistentes por papel)         (site aberto)
  pauta · ata · deliberações    presidência · secretaria        assistente do cidadão
  acervo · PECTI/GTs · agenda   coordenação de GT · conselheiro  (só dados abertos)
  ecossistema · comunicação     novo conselheiro · curador
  indicadores · normas          encarregado LGPD · operação
  articulação PMC/ELI · suporte
        └──────────────────────────────┼───────────────────────────────┘
                        ┌──────────────┴───────────────┐
                        │  GUARDIÕES TRANSVERSAIS        │  LGPD · fontes e fatos ·
                        │  (passagem obrigatória)        │  auditoria · segurança
                        └──────────────┬───────────────┘
                        ┌──────────────┴───────────────┐
                        │  MEMÓRIA COMUM ABERTA          │  data/*.json · acervo/ ·
                        │  (repositório + API v1)        │  docs/ · trilha de auditoria
                        └──────────────────────────────┘
```

### Níveis de autonomia (definidos em cada skill)

| Nível | O agente pode | Exemplo |
|---|---|---|
| 0 – Consulta | responder com fontes | "Quais encaminhamentos do GT Talentos estão atrasados?" |
| 1 – Rascunho | produzir minuta para revisão humana | minuta de ata, de pauta, de relatório |
| 2 – Ação reversível | gravar em ramo, fila ou rascunho | abrir PR com eventos novos, pré-triar a fila da curadoria |
| 3 – Publicação | publicar ou enviar | **sempre** com aprovação explícita do responsável pelo ato |

## 4. Guardiões transversais

| Agente | Skill | Função | Status |
|---|---|---|---|
| **Guardião LGPD** | `cmcti-lgpd-verificador` | Bloqueia CPF, RG, contatos pessoais, metadados e nomes fora da função pública em toda saída publicável | existe |
| **Verificador de fontes** | `cmcti-fontes` | Confere reuniões, datas, atos e registros citados contra os dados abertos, marca números sem fonte e reprova divergências | existe |
| **Auditor** | parte de `cmcti-operacao` | Verifica a integridade da trilha selada de auditoria, onde ficam registrados os atos de curadoria | existe |
| **Sentinela de segurança** | `cmcti-operacao` + `npm run sondar` | Sonda periódica, saúde, atualização de dependências | existe |

## 5. Agentes organizacionais

Cada ficha traz missão, skills, entradas, saídas, quem decide e o que fica vedado.

### 5.1 Coordenador do squad (`coordenador`)
- **Missão:** orquestrar o ciclo de cada reunião e distribuir pedidos para o agente certo.
- **Skills:** `cmcti-ciclo-reuniao` (cronograma e situação do ciclo), `cmcti-relatorio`, `cmcti-deliberacoes` e `cmcti-assistente` (pacotes dos agentes).
- **Saídas:** cronograma do ciclo (seção 7), lembretes de prazos para a Secretaria Executiva, painel de pendências.
- **Decide:** Secretaria Executiva.
- **Vedado:** convocar ou enviar mensagens sem aprovação.

### 5.2 Pauta e convite
- **Skills:** `cmcti-pauta-convite`.
- **Entradas:** encaminhamentos abertos, pedidos de inclusão de pauta, calendário.
- **Saídas:** minuta de pauta no padrão (abertura, expediente, aprovação de ata, ordem do dia) e convite.
- **Decide:** Presidência, com a Secretaria Executiva.

### 5.3 Ata e deliberações
- **Skills:** `cmcti-ata`, `cmcti-deliberacoes`.
- **Entradas:** notas da Secretaria Executiva (nunca gravação de áudio sem consentimento expresso de todos os presentes).
- **Saídas:** minuta de ata no modelo oficial (I a VII), deliberações e encaminhamentos estruturados com responsável institucional e prazo.
- **Decide:** o Plenário aprova a ata, e a Presidência e a Secretaria Executiva assinam.
- **Vedado:** atribuir falas a pessoas além do registro de função; incluir lista de presença nominal na versão pública.

### 5.4 Acervo e memória institucional
- **Skills:** `cmcti-acervo`, `cmcti-lgpd-verificador`.
- **Função:** publicar atos oficiais, limpar metadados, classificar como `publicado`, `somente_link` ou `nao_publicado`, manter a linha do tempo (`/memoria`) e listar lacunas (hoje: atas 84ª, 85ª e 90ª, regimento interno).
- **Decide:** Secretaria Executiva e curadoria.

### 5.5 PECTI e projetos estratégicos (um por GT)
- **Skills:** `cmcti-projeto-estrategico`, instanciada seis vezes, uma por GT, com parâmetros próprios.
- **Função:** estruturar os planos de trabalho no formulário do CMCTI (problema, público, solução, indicadores, marcos), acompanhar a situação dos 20 projetos, preparar o relatório do GT ao Plenário e apontar dependências entre GTs.
- **Decide:** a coordenação do GT valida, e o Plenário aprova.

### 5.6 Agenda e ecossistema
- **Skills:** `cmcti-agenda`, `cmcti-ecossistema`.
- **Função:** agenda central (MVP do GT Engajamento e Pertencimento), importação de agendas públicas, mapa de instituições e composição por segmento, sugestão de conexões *entre instituições* (não entre pessoas).
- **Decide:** curadoria.

### 5.7 Comunicação (`cmcti-comunicacao`)
- **Função:** transformar deliberações e marcos em textos públicos: nota pós-reunião, boletim da agenda, resumo em linguagem simples e versão acessível. Apoia o GT Visibilidade Global com versões em inglês.
- **Decide:** Presidência (comunicação institucional) e assessoria da PMC.
- **Vedado:** publicar em redes sociais, falar em nome do conselho sem aprovação, usar imagem de pessoas.

### 5.8 Indicadores e relatório (PDCA)
- **Skills:** `cmcti-relatorio`, mais o painel `/painel`.
- **Função:** relatório de situação, cumprimento de encaminhamentos, ritmo das reuniões, avanço do PECTI e cobertura do acervo. Gera insumo para o relatório anual.
- **Decide:** Diretoria Executiva.

### 5.9 Normas e regimento (`cmcti-normas`)
- **Função:** consultar o marco legal (Leis nº 14.739/2013, 16.165/2021 e 16.420/2023, Decreto nº 22.946/2023, regimento interno) para quórum, prazos de convocação, mandatos, suplência e competências. Aponta riscos de forma, sem dar parecer jurídico.
- **Decide:** Presidência e Secretaria Executiva; dúvidas jurídicas vão à Procuradoria do Município.
- **Depende de:** regimento interno, já pedido à Secretaria Executiva. Até ele chegar, quórum, votação, suplência e prazo de convocação saem como "a confirmar". As regras confirmadas têm fonte em `skills/cmcti-normas/parametros.json`.

### 5.10 Articulação com a PMC e o Programa ELI (`cmcti-articulacao`)
- **Função:** mapear a aderência de cada projeto do PECTI às políticas municipais, ao Plano Diretor Estratégico e às recomendações do Programa ELI. Também acompanha editais e chamadas públicas de fomento (FAPESP, Finep, MCTI) relevantes para os GTs.
- **Saídas:** matriz de alinhamento (11 dos 17 projetos têm correspondência no plano preliminar do ELI), entregas do ELI que passam pelo CMCTI e boletim de fomento com portais oficiais. Edital só entra cadastrado com fonte.
- **Decide:** Diretoria Executiva.

### 5.11 Suporte e atendimento
- **Skills:** `cmcti-suporte`.
- **Função:** triagem de chamados com protocolo, respostas-padrão, pedidos de titulares (LGPD art. 18) encaminhados ao Encarregado.
- **Decide:** Secretaria Executiva e Encarregado LGPD.

### 5.12 Curadoria
- **Skills:** `cmcti-curadoria`.
- **Função:** pré-triar a fila (natureza pública, LGPD, sigilo, exatidão) com recomendação justificada, e incorporar as contribuições aprovadas por pull request.
- **Decide:** curador humano. O agente nunca aprova sozinho.

### 5.13 Operação
- **Skills:** `cmcti-operacao`.
- **Função:** implantação, backup, restauração, sonda de segurança, migração para a infraestrutura da PMC.
- **Decide:** responsável técnico.

## 6. Assistentes individuais (por papel)

Rodam **no ambiente de quem usa** (Claude, outro assistente, ou localmente) e carregam as skills do papel. Leem a memória comum aberta. Documentos internos da pessoa ou da instituição ficam só na sessão dela.

| Assistente | Para quem | O que faz | Skills que carrega |
|---|---|---|---|
| **Presidência** | Presidente e Vice | Briefing antes da reunião (pauta, pendências, riscos de quórum), roteiro de condução, rascunho de falas institucionais, acompanhamento do PECTI | pauta-convite, deliberacoes, relatorio, normas, comunicacao |
| **Secretaria Executiva** | Equipe da SMDETI | Ciclo completo da reunião, atas, acervo, prazos, respostas a pedidos e ofícios | ciclo-reuniao, ata, acervo, deliberacoes, suporte, normas |
| **Coordenação de GT** | Coordenadores | Plano de trabalho, pauta do GT, status dos projetos, relatório ao Plenário, mapa de parceiros possíveis | projeto-estrategico, agenda, ecossistema, articulacao |
| **Conselheiro** | Titulares e suplentes | Resumo do que vai ser deliberado e do histórico do tema, pendências da sua instituição, preparo da posição institucional (o agente organiza argumentos; a posição é da instituição) | `cmcti-briefing`, deliberacoes, fontes |
| **Novo conselheiro** | Quem toma posse | Onboarding: o que é o CMCTI, marco legal, GTs, PECTI, como funcionam as reuniões, glossário, as 5 últimas atas resumidas | `cmcti-onboarding`, normas |
| **Representante do ecossistema** | ICTs, empresas, hubs | Como participar, como sugerir evento ou instituição, onde a instituição se encaixa no PECTI | ecossistema, agenda, suporte |
| **Curador** | Curadores | Fila pré-triada com motivos, checklist LGPD, incorporação ao repositório | curadoria, lgpd-verificador |
| **Encarregado LGPD** | Encarregado | Pedidos de titulares, registro de incidentes, revisão de RIPD | suporte, lgpd-verificador |
| **Operação** | Responsável técnico | Deploy, backup, sonda, migração | operacao |

Cada assistente é ativado com `node skills/cmcti-assistente/scripts/assistente.js pacote --agente <id>`. O comando gera as instruções do papel a partir do registro: missão, limites, skills com comandos e guardiões. Elas servem para carregar num assistente de IA compatível ou para uma pessoa seguir sem IA.

**Assistente do cidadão (camada pública, `/perguntar`):** responde no site só com o que está nos dados abertos, sempre com links. Não usa serviço externo de IA. Sem fonte, ele não responde. Perguntas com dados pessoais são recusadas e não aparecem de volta na página. Perguntas sobre quórum, votação e suplência levam ao regimento, que ainda não foi publicado. Nem o servidor nem o nginx guardam a pergunta, porque os logs registram só o caminho; existe apenas uma contagem anônima em memória.

## 7. Ciclo da reunião com o squad

| Quando | Agente | Entrega | Responsável humano |
|---|---|---|---|
| D-20 | Coordenador | Lista de encaminhamentos vencendo e pedidos de pauta | Secretaria Executiva |
| D-15 | Pauta e convite | Minuta de pauta e convite | Presidência aprova |
| D-10 | Normas | Checagem de prazo de convocação e de matérias que exigem quórum especial | Secretaria Executiva |
| D-7 | PECTI (por GT) | Status de cada GT para o expediente | Coordenações validam |
| D-3 | Assistentes individuais | Briefings para Presidência e conselheiros | cada pessoa |
| D0 | Ata | Estrutura de notas pronta para a Secretaria preencher | Secretaria Executiva |
| D+3 | Ata e deliberações | Minuta de ata e encaminhamentos estruturados | Secretaria revisa |
| D+5 | Comunicação | Nota pública pós-reunião | Presidência aprova |
| Reunião seguinte | Acervo | Ata aprovada publicada, linha do tempo atualizada | Plenário aprova a ata; curadoria publica |
| Mensal | Indicadores | Relatório de situação e painel | Diretoria Executiva |

## 8. Como cada skill é flexível e aprimorável

Estrutura padrão de uma skill do squad:

```
skills/
  squad.json          # registro: agentes, camada, skills, autonomia, responsável, vedações
  cmcti-<nome>/
    SKILL.md          # quando usar, passos, regras e vedações
    scripts/          # ferramentas determinísticas (validação, geração, LGPD, fontes)
    avaliacoes.json   # casos: comando + saída esperada ou proibida, ou regra exigida no SKILL.md
    CHANGELOG.md      # versões e motivo de cada mudança
    parametros.json   # (quando houver) o que é específico do conselho: modelo de ata, GTs, prazos
```

`npm run avaliar` roda todos os casos numa cópia isolada do repositório; o CI roda a cada mudança. Os testes conferem a coerência do registro: toda skill pertence a um agente, todo agente tem responsável humano e autonomia de 0 a 3.

- **Flexível:** o que muda de conselho para conselho fica em `parametros.json`, e não no texto da skill. Assim o mesmo squad serve a outros conselhos municipais (Educação, Saúde) ou a outra cidade trocando só os parâmetros. As skills se compõem: o assistente de cada papel é uma lista de skills, não código novo.
- **Aprimorável:**
  1. Uso → quem usa sinaliza erro ou sugestão por `/participar?tipo=correcao` ou issue no GitHub.
  2. O erro vira caso em `avaliacoes.json` (ex.: "ata atribuiu fala a pessoa" → caso proibido).
  3. A mudança na skill vem por pull request, com `npm test`, as avaliações e o verificador LGPD no CI.
  4. A revisão fica com a curadoria. Mudança de nível de autonomia exige aprovação do GT Governança Eficaz.
  5. Versão nova no `CHANGELOG.md`, e a página `/agentes` mostra o que mudou.
- **Medição (sem dados pessoais):** tempo da reunião até a ata publicada, percentual de encaminhamentos em dia, retrabalho das minutas (quanto o humano alterou), bloqueios do guardião LGPD, perguntas do cidadão sem resposta.

## 9. Governança do squad

- **Dono:** GT Governança Eficaz, que propõe ao Plenário uma **Carta de Uso de IA do CMCTI**: princípios da seção 1, vedações, níveis de autonomia, responsáveis.
- **Transparência:** página pública `/agentes` com cada agente, sua versão, seu nível de autonomia e o humano responsável. Documentos gerados com apoio de IA levam essa indicação no rodapé.
- **Vedações gerais:**
  - votar, deliberar ou representar o conselho;
  - ler conversas privadas (WhatsApp, e-mail pessoal);
  - montar perfil de pessoas;
  - publicar sem responsável humano;
  - usar dados fora de fonte aberta ou autorizada.
- **Revisão:** semestral, com relatório das métricas e dos incidentes.

## 10. Implantação em fases

| Fase | Entrega | Esforço |
|---|---|---|
| 1. Consolidar ✓ | Registro do squad, avaliações e histórico nas 13 skills, `cmcti-fontes` e a página `/agentes` | concluída em 06/12/2026 (v1.5.0) |
| 2. Ciclo da reunião ✓ | `cmcti-ciclo-reuniao`, `cmcti-normas` (regras confirmadas com fonte; o resto "a confirmar" até o regimento) e `cmcti-comunicacao` | concluída em 06/12/2026 (v1.6.0); falta o piloto numa reunião ordinária |
| 3. Assistentes individuais ✓ | `cmcti-assistente` (pacotes dos 26 agentes), `cmcti-briefing` e `cmcti-onboarding` | concluída em 06/12/2026 (v1.6.0) |
| 4. Camada pública e articulação ✓ | Assistente do cidadão em `/perguntar` e `cmcti-articulacao` (matriz PECTI × ELI × políticas, entregas que passam pelo CMCTI, boletim de fomento) | concluída em 06/12/2026 (v1.6.0) |
| 5. Avaliação | Relatório ao Plenário, Carta de Uso de IA revisada, decisão de continuidade | após 2 ciclos de reunião |

## 11. Como conferir que o squad funciona

- `npm run avaliar` roda os casos de avaliação de todas as skills numa cópia isolada do repositório. Hoje são 20 skills e cerca de 70 casos. Os casos conferem o conteúdo (fontes, links, datas) e a atuação: o agente recusa, bloqueia ou se recusa a inventar quando deve.
- `npm test` confere:
  - a coerência do registro (todo agente ativo, com responsável humano e skills existentes);
  - os guardiões (dado pessoal e referência falsa bloqueiam a entrega);
  - o assistente do cidadão (resposta com fonte, recusa de dados pessoais, sem cache).
- Toda entrega dos agentes de ciclo, normas, comunicação, articulação, briefing e onboarding termina com o rodapé da revisão automática. O rodapé informa: LGPD ok, quantas referências foram conferidas e quem responde pela versão final. Entrega reprovada sai com código 1 e sem texto.

Dependências externas: regimento interno e atas faltantes (pedidos à Secretaria Executiva), designação do Encarregado LGPD, decisão sobre a hospedagem definitiva (PMC).

## 12. Onde os agentes executam

Todos os agentes rodam na VM do Google Cloud que hospeda a plataforma, dentro da mesma imagem (`cmcti-plataforma`), em contêineres isolados do projeto compose `cmcti`:

| Contêiner | Agentes | Como é acionado |
|---|---|---|
| `cmcti-app-1` | Assistente do cidadão (`/perguntar`), guardiões LGPD e de fontes, registro `/agentes` | pelo site e pela API |
| `cmcti-wa-1` | Agentes de consulta pelo comando `/cmcti` (briefing, ciclo, pendências, normas, articulação, agenda, glossário, perguntas com fonte) | mensagem nos grupos autorizados do WhatsApp |
| `cmcti-agentes-1` | Sentinela, coordenador, suporte, articulação e indicadores | agendador (`scripts/agentes-agendados.js`) em horário de Brasília |

| Rotina | Agente | Quando |
|---|---|---|
| Saúde da plataforma e trilha de auditoria | sentinela | diário, 06:00 |
| Sonda de segurança (modo seguro) | sentinela | domingo, 04:30 |
| Situação do ciclo (última reunião até D+30 e a próxima registrada) | coordenador | diário, 07:00 |
| Encaminhamentos e propostas em aberto | coordenador | diário, 07:05 |
| Prazos de chamados e pedidos de titulares | suporte | diário, 07:10 |
| Boletim de fomento | articulação | segunda, 07:15 |
| Relatório de situação | indicadores | dia 1, 07:30 |

As entregas ficam em `deploy/dados/agentes/AAAA-MM-DD/<rotina>.md` e o resumo em `deploy/dados/agentes/situacao.json` (estado `ok`, `alerta` ou `falha`), guardados por 90 dias. Para conferir: `docker compose -f compose.yml -f compose.agentes.yml exec agentes node scripts/agentes-agendados.js --uma-vez`.

Os agentes de autonomia 2 que gravam no repositório (acervo, curadoria, agenda, operação) e os de rascunho que dependem de insumo humano (pauta, ata, comunicação, normas) também rodam a partir da mesma imagem na VM, mas só quando a pessoa responsável os aciona. Nenhum deles publica ou envia sozinho (seção 1). Os assistentes individuais continuam podendo rodar no ambiente de quem usa, carregando o pacote do papel.
