---
name: cmcti-curadoria
description: Guia e ferramentas da curadoria da plataforma aberta do CMCTI — triagem LGPD de contribuições (eventos, instituições, documentos, correções), aprovação/recusa com motivo, incorporação das contribuições aprovadas ao repositório público (data/*.json) via pull request e gestão de tokens de curadores. Use ao moderar a fila ou ao designar novos curadores.
---

# Curadoria

## Fila de contribuições (`/admin`)
Para cada contribuição pendente, siga esta ordem:
1. **Natureza pública**: o conteúdo é público? O evento é aberto? O link é de fonte oficial?
2. **LGPD**: o filtro automático já bloqueou CPF, telefones etc. Confira também nomes de pessoas fora da função pública, fotos e links para perfis pessoais. Se houver, **recuse** e explique.
3. **Sigilo e propriedade**: documentos internos, propostas comerciais e dados estratégicos de empresas devem ser **recusados**.
4. **Exatidão**: a fonte confirma? Datas e locais estão coerentes?
5. Decida: **Aprovar e publicar** (entra na hora na API e nas páginas) ou **Recusar** (com motivo, que aparece na consulta do protocolo).

Toda decisão fica na trilha de auditoria (hash encadeado).

## Levar as contribuições aprovadas ao repositório (fonte canônica)
```bash
# baixe /admin/exportar-contribuicoes.json (logado) e incorpore:
node skills/cmcti-curadoria/scripts/incorporar.js contribuicoes-aprovadas.json
npm run verificar && git checkout -b dados/contribuicoes-AAAA-MM-DD && git commit -am "dados: contribuições aprovadas" && git push
```
Abra um pull request. O CI valida esquemas, LGPD e acervo.

## Designar curador
```bash
node scripts/gerar-chaves.js apelido-curador curador     # gera a linha CMCTI_CURADORES e o token
```
Acrescente a linha em `CMCTI_CURADORES` no `.env` do servidor (separando com vírgula) e reinicie. Entregue o token por canal seguro.
Para revogar um curador, remova a entrada dele e reinicie. Use apelidos, não nomes completos nem e-mails.
