---
name: cmcti-acervo
description: Publica documentos oficiais e públicos (atas, pautas, planos, convites, apresentações) no acervo aberto do CMCTI — limpa metadados pessoais de PDF/DOCX, verifica LGPD, calcula SHA-256 e gera a entrada do catálogo data/documentos.json. Use quando houver um novo documento do CMCTI, da Prefeitura ou da CIW para disponibilizar.
---

# Acervo aberto do CMCTI

## Critérios de publicação (decida antes de rodar)
| Situação | Quando | Como fica |
|---|---|---|
| `publicado` | documento oficial/público **sem** dados pessoais além de nomes em função pública, verificado | arquivo em `acervo/` + entrada no catálogo |
| `somente_link` | documento público que contém dados pessoais de terceiros (Diário Oficial completo), leis, notícias de terceiros, ou arquivo cujos metadados não puderam ser limpos | só o link da fonte oficial |
| `nao_publicado` | documento interno, de terceiros sem autorização, não verificável (imagem escaneada) ou ainda não obtido | entrada com `motivo` explicando |

Nunca publique: propostas comerciais, documentos de empresas, relatórios de terceiros sem licença aberta, listas de presença, contatos.

## Passo a passo
```bash
# 1. copie o arquivo para a pasta certa com nome padronizado
cp "ATA 92ª.docx" acervo/atas/ata-092-2027-02-26.docx
# 2. limpe metadados, verifique e gere a entrada do catálogo
node skills/cmcti-acervo/scripts/publicar.js acervo/atas/ata-092-2027-02-26.docx \
  --id ata-092 --titulo "Ata da 92ª Reunião Ordinária do CMCTI" --tipo ata --data 2027-02-26 --reuniao reuniao-092
# 3. confira o resultado e rode a verificação completa
npm run verificar
```
O script **recusa** publicar se sobrar dado pessoal ou metadado. Nesse caso: edite o documento, ou cadastre como `somente_link`/`nao_publicado`.

## Convenções de nome
`acervo/atas/ata-NNN-AAAA-MM-DD.ext`, `acervo/planos/<slug>.pdf`, `acervo/convites/<slug>.pdf`, `acervo/pautas/pauta-NNN-AAAA-MM-DD.pdf`.

## Depois de publicar
Vincule o documento à reunião (`documentos` em `data/reunioes.json`), faça commit e abra um pull request. O CI repete todas as verificações.
