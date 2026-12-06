# Como contribuir

Toda contribuição é **pública** (CC BY 4.0 para dados e textos, MIT para código). **Não** inclua dados pessoais nem informações proprietárias ou sigilosas.

## Dados e documentos
- Pelo site: `/participar` (evento, instituição, documento público por link, correção).
- Pelo GitHub: edite `data/*.json` ou use as skills (`skills/`), rode `npm test && npm run verificar` e abra um PR.
- Documentos para o acervo: siga a skill `skills/cmcti-acervo` (o script limpa os metadados e verifica antes de catalogar).

## Código
1. `npm test` e `npm run verificar` precisam passar.
2. Sem novas dependências externas sem discussão prévia (princípio de soberania tecnológica).
3. Mudou o tratamento de dados pessoais? Atualize `docs/lgpd/` no mesmo PR.
4. Mensagens de commit em português, no imperativo ("adiciona", "corrige").

## Conduta
Respeito, foco no interesse público e boa-fé. Ver [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
