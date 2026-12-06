# Análise do protótipo CMCTI-OS (Lovable) e o que foi integrado

Análise feita em 06/12/2026 a partir do código do protótipo (React + Lovable Cloud, versão 2.3.0 de 31/03/2026). O banco de dados estava inacessível (projeto pausado) e os dados de exemplo do código estão vazios, então **nenhum conteúdo foi copiado do protótipo**: o conteúdo dos novos módulos vem das atas oficiais.

## Integrado (reimplementado sobre dados abertos)
| CMCTI-OS | Nesta plataforma |
|---|---|
| Painel e Métricas PDCA | `/painel` e `/painel.json`, com indicadores calculados dos dados abertos |
| Reuniões (decisões) e Tarefas (Kanban) | `/deliberacoes`: deliberações, informes e quadro de encaminhamentos; dados em `data/deliberacoes.json` |
| Propostas (fluxo rascunho → aprovada) | `/propostas`, `data/propostas.json` e envio público com curadoria |
| Memória institucional (linha do tempo) | `/memoria`, gerada automaticamente das coleções |
| Documentação e histórico de versões | `/documentacao` (`docs/MODULOS.md` e `CHANGELOG.md`) |
| Módulo LGPD (dashboard, compliance, consentimentos, incidentes, RIPD) | Já existia na Central LGPD (`/lgpd`) |
| Termos de uso com versão de aceite | Já existia (ciência versionada em cada contribuição) |
| Auditoria | Já existia (trilha encadeada por hash em `/lgpd/auditoria`) |
| Papéis e permissões | Tabela de papéis em `docs/MODULOS.md` |

## Não integrado, e por quê
- **Contas de usuário, perfis, fotos e WhatsApp dos membros:** dados pessoais de conselheiros; a plataforma publica a composição só por instituição.
- **Fórum de discussões e chat:** conteúdo de pessoas identificadas num site público; as discussões continuam nos canais do conselho.
- **Assistente de IA, personas, estúdio de avatares, configuração de LLM:** dependem de serviços proprietários e de chaves de API. As skills abertas cumprem o papel de automação.
- **Importação de ZIP do WhatsApp:** processaria mensagens pessoais.
- **Análise de documentos por IA e monitor de erros:** substituídos pela verificação LGPD automática e pelo `/saude`.

## Observação de segurança sobre o protótipo
O código do CMCTI-OS define um e-mail fixo com acesso total (super administrador) direto no front-end, fora do controle de papéis do banco. Recomenda-se mover essa regra para o banco (tabela de papéis e RLS) antes de qualquer uso com dados reais.
