# Política de retenção e eliminação

| Dado | Prazo | Gatilho | Como é eliminado |
|---|---|---|---|
| Contato de contribuição | 90 dias | criação | expurgo automático (verificação a cada 6 h) |
| Contato de chamado | 180 dias | criação | expurgo automático |
| Contato de pedido de titular | 5 anos | criação | expurgo automático (prova de atendimento; prazo prescricional) |
| Protocolos (sem dado pessoal) | permanente | — | — |
| Trilha de auditoria (sem dado pessoal de terceiros) | permanente | — | — |
| Backups | 14 dias (rotação) | criação | rotação automática; contatos continuam cifrados |
| Logs do contêiner (sem IP) | ~15 MB (rotação) | tamanho | rotação do Docker |
| Logs do nginx (sem IP) | conforme logrotate do host | — | logrotate |

O titular pode pedir a eliminação antecipada a qualquer momento em `/privacidade/titular`.
