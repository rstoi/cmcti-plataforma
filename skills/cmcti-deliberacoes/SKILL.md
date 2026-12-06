---
name: cmcti-deliberacoes
description: Registra e acompanha as deliberações, informes e encaminhamentos das reuniões do CMCTI (quadro Kanban da plataforma) e o fluxo das propostas ao conselho (rascunho → em discussão → revisada → aprovada → arquivada). Lista pendências e atrasos para a pauta da próxima reunião. Use depois de cada ata e antes de montar a pauta.
---

# Deliberações, encaminhamentos e propostas

Os dados ficam em `data/deliberacoes.json` e `data/propostas.json` (dados abertos, CC BY 4.0) e aparecem em `/deliberacoes`, `/propostas`, `/painel` e `/memoria`.

## Regras
- Fonte sempre: a ata oficial ou outro documento público da reunião.
- Pessoas só pelo **cargo** ou pela **instituição** (ex.: "Vice-Presidência", "Sebrae-SP"). Nunca contato pessoal.
- `informe` não tem situação (`nao_se_aplica`). Encaminhamento aberto com prazo vencido aparece como **atrasado** automaticamente.
- Situação desconhecida: use `a_confirmar`, não invente.

## Comandos
```bash
# incluir deliberação, informe ou encaminhamento
node skills/cmcti-deliberacoes/scripts/deliberacoes.js incluir --reuniao reuniao-092 --tipo encaminhamento \
  --titulo "Enviar o relatório anual do Sandbox" --responsavel "SMDETI" --prazo 2027-03-26 --fonte "Ata da 92ª reunião"
# mudar a situação de um encaminhamento
node skills/cmcti-deliberacoes/scripts/deliberacoes.js situacao e090-lideranca concluida
# pendências e atrasos (Markdown, para a pauta "Acompanhamento de encaminhamentos")
node skills/cmcti-deliberacoes/scripts/deliberacoes.js pendencias
# avançar uma proposta no fluxo (registra no histórico)
node skills/cmcti-deliberacoes/scripts/deliberacoes.js proposta cidades-mais-inteligentes revisada --nota "Detalhamento recebido"
```
Depois: `npm run verificar` e `npm test`.

## Opções de `incluir`
`--reuniao` (id existente) · `--tipo deliberacao|encaminhamento|informe` · `--titulo` · `--descricao` · `--resultado aprovada_unanimidade|aprovada|rejeitada|registrada` · `--responsavel` · `--prazo AAAA-MM-DD` · `--situacao` · `--projeto` · `--proposta` · `--fonte` · `--id`
