# Registro das Operações de Tratamento (LGPD art. 37)

| # | Operação | Titulares | Dados | Finalidade | Base legal | Compartilhamento | Retenção | Segurança |
|---|---|---|---|---|---|---|---|---|
| 1 | Contribuição pública | contribuidores | e-mail e nome (opcionais) | retorno sobre a contribuição | art. 7º, I | nenhum | 90 dias | AES-256-GCM, HMAC, auditoria |
| 2 | Chamado de suporte | usuários (conselheiros, PMC, parceiros, público) | e-mail; nome opcional; descrição mascarada | atendimento | art. 7º, I e V | nenhum | 180 dias | idem |
| 3 | Pedido de titular | titulares | e-mail; nome opcional; detalhes mascarados | cumprir arts. 18 e 19 e provar o atendimento | art. 7º, II | ANPD, se requisitado | 5 anos | idem |
| 4 | Curadoria | curadores | apelido e papel | controle de acesso e auditoria | art. 7º, IX; art. 46 | nenhum | enquanto durar a função; auditoria permanente | token por hash; sessão HMAC |
| 5 | Publicação de atos oficiais | agentes públicos citados em atas oficiais | nome e cargo constantes do ato | transparência pública (LAI) | art. 7º, II e III; art. 7º, § 3º (dados de acesso público) | público | permanente | sanitização de metadados; sem CPF ou contato |

Controladora: Baita Aceleradora (operação atual). Operadores: nenhum (hospedagem própria, sem subprocessadores de dados pessoais). Transferência internacional: não há.
