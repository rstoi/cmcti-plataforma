# Relatório de Impacto à Proteção de Dados Pessoais (RIPD)

Versão 2026-12-05 · LGPD art. 5º, XVII, e art. 38 · Revisão: trimestral ou a cada mudança de tratamento.

## 1. Descrição do tratamento
A plataforma publica informação **institucional e pública** sobre o CMCTI. O tratamento de dados pessoais é **acessório e mínimo**: só o contato (e-mail e, se quiser, o nome) de quem envia uma contribuição, abre um chamado ou faz um pedido de titular, para dar retorno a essa pessoa.

## 2. Necessidade e proporcionalidade
| Dado | Necessário? | Alternativa avaliada |
|---|---|---|
| E-mail em contribuição | não: é **opcional** | contribuição anônima é aceita |
| E-mail em chamado ou pedido de titular | sim, para responder | não há canal de resposta sem contato |
| Nome | não: opcional | — |
| IP | não é armazenado | limitação de taxa em memória com HMAC efêmero; logs sem IP |
| Cookies de visitantes | não há | — |
| Dados de conselheiros (nome, CPF, telefone) | **não** são tratados | a composição é publicada por instituição; a portaria oficial entra só como link |

## 3. Riscos e medidas
| Risco | Prob. | Impacto | Medidas | Risco residual |
|---|---|---|---|---|
| Publicação indevida de dado pessoal por contribuidor | média | alto | filtro automático (CPF, RG, telefone, e-mail, sensíveis); curadoria humana; ciência obrigatória; remoção prioritária (P0) | baixo |
| Dado pessoal em **metadados** de documentos | alta (ocorreu: CPF no "Author") | alto | sanitização automática de PDF e DOCX; verificação no CI; "só link" quando não dá para sanitizar | baixo |
| Vazamento do banco | baixa | médio | contatos cifrados (AES-256-GCM), chave fora do banco; contêiner isolado; backups com a mesma cifra | baixo |
| Acesso indevido de curador | baixa | médio | token individual (só o hash fica configurado); trilha de auditoria encadeada; cada leitura de contato é registrada | baixo |
| Retenção excessiva | média | baixo | expurgo automático (90, 180 dias ou 5 anos); transparência pública dos números | muito baixo |
| Reidentificação a partir dos dados abertos | baixa | médio | dados abertos sem pessoas físicas; termos proíbem perfilamento | muito baixo |
| Dados de menores (projetos de STEM em escolas) | baixa | alto | a plataforma não coleta dados de menores; projetos com menores devem ter tratamento próprio, fora da plataforma | baixo |

## 4. Conclusão
O tratamento é **compatível** com a LGPD, com risco residual **baixo**, desde que se mantenham: (a) a curadoria ativa; (b) a designação do encarregado; (c) as revisões periódicas deste relatório.
