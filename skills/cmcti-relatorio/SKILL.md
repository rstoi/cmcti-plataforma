---
name: cmcti-relatorio
description: Gera o relatório de situação do CMCTI (reuniões realizadas e previstas, atas pendentes de publicação, documentos por disponibilidade, projetos estratégicos por situação e GT, agenda dos próximos eventos, saúde da plataforma) em Markdown, para a leitura de expediente, para a Prefeitura ou para os conselheiros. Use antes de cada reunião ou para prestação de contas.
---

# Relatório de situação do CMCTI

```bash
node skills/cmcti-relatorio/scripts/relatorio.js                 # a partir de data/
node skills/cmcti-relatorio/scripts/relatorio.js --api https://<endereco-da-plataforma>   # a partir da API pública
```
O relatório traz as **pendências acionáveis** (ex.: "atas das 84ª, 85ª e 90ª não disponíveis no acervo") para a secretaria executiva resolver.
Ele é público por natureza: só usa dados abertos.
