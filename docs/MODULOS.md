# Documentação da plataforma

Plataforma aberta do CMCTI Campinas: código MIT, dados CC BY 4.0, sem contas de visitantes, sem cookies de rastreamento e sem serviços proprietários. Toda página tem uma versão em dados abertos (`/api/v1`).

## Módulos
| Módulo | Endereço | O que faz |
|---|---|---|
| Painel | `/painel` | Indicadores do conselho pelo ciclo PDCA: projetos e propostas (planejar), reuniões e eventos (executar), conclusão de encaminhamentos e atas disponíveis (verificar), pendências e atrasos (agir). JSON em `/painel.json`. |
| Reuniões | `/reunioes` | Calendário, pauta, local, anfitriã, deliberações estruturadas e documentos de cada reunião. |
| Deliberações e encaminhamentos | `/deliberacoes` | Decisões, informes e encaminhamentos extraídos das atas. Os encaminhamentos aparecem num quadro por situação (atrasados, pendentes, em andamento, a confirmar, concluídos); atraso é calculado pelo prazo. |
| Propostas | `/propostas` | Propostas ao conselho com fluxo rascunho → em discussão → revisada → aprovada → arquivada, histórico e deliberações relacionadas. O público pode enviar propostas em `/participar?tipo=proposta`. |
| Memória institucional | `/memoria` | Linha do tempo por ano e mês, montada automaticamente a partir de reuniões, decisões, documentos, marcos das propostas e eventos do conselho. Filtro por categoria e busca. |
| Documentos | `/documentos` | Acervo com metadados limpos, verificação LGPD e hash SHA-256 de cada arquivo. |
| PECTI e GTs | `/pecti` | Os 6 eixos e os 15 projetos estratégicos do PECTI 2026-2028, mais as iniciativas acompanhadas. |
| Agenda | `/agenda` | Eventos do conselho e do ecossistema, com assinatura iCal. |
| Ecossistema | `/ecossistema` | Instituições do ecossistema e composição do conselho por segmento. |
| Dados abertos | `/dados` | Todas as coleções em JSON e CSV, com JSON Schema e Data Package. |
| Skills | `/skills` | Biblioteca aberta de skills (pauta, ata, deliberações, agenda, acervo, LGPD, fontes, relatórios, operação). |
| Squad de agentes | `/agentes` | Agentes de IA que assessoram o conselho, montados sobre as skills: guardiões, agentes organizacionais, assistentes por papel e camada pública (26 agentes ativos), com nível de autonomia, responsável humano e vedações. Registro em `/api/v1/agentes.json`; proposta em `docs/SQUAD-AGENTES.md`. |
| Perguntar | `/perguntar` | Assistente do cidadão: responde perguntas só com os dados abertos, sempre com link da fonte. Recusa perguntas com dados pessoais e não guarda a pergunta. |
| Participar | `/participar` | Envio de eventos, instituições, links de documentos, propostas e correções, com curadoria. |
| Suporte | `/suporte` | Chamados de suporte e incidentes, com protocolo. |
| Central LGPD | `/lgpd` | Declarações, atendimento ao titular, checklist automático, relatório e auditoria encadeada. |
| Curadoria | `/admin` | Área restrita para aprovar contribuições e responder chamados. |

## Papéis
A plataforma pública não tem contas: qualquer pessoa lê tudo e pode contribuir. A escrita no acervo acontece por dois caminhos auditados:

| Papel | Como atua |
|---|---|
| Público (cidadãos, empresas, imprensa) | Lê, baixa dados e envia contribuições e propostas pelo formulário, com protocolo. |
| Conselheiros e GTs | Enviam propostas e correções; os líderes atualizam os projetos pela skill `cmcti-projeto-estrategico`. |
| Secretaria executiva | Fornece atas e documentos; registra deliberações com a skill `cmcti-deliberacoes`. |
| Curadoria | Aprova ou recusa contribuições em `/admin`; toda decisão entra na trilha de auditoria. |
| Operação técnica | Mantém o código, publica o acervo pelo repositório e responde a incidentes. |

## Origem dos módulos de gestão
Painel, deliberações, propostas e memória vêm da análise do protótipo CMCTI-OS (ver [CMCTI-OS.md](CMCTI-OS.md)), reimplementados aqui sobre dados abertos.
