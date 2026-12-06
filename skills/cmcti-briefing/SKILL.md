---
name: cmcti-briefing
description: Assistente do conselheiro e da Presidência do CMCTI. Prepara o briefing de uma reunião só com dados abertos — data, local, pauta, histórico de cada item com links, ata a aprovar, encaminhamentos em aberto, pendências que citam a instituição do conselheiro e panorama do PECTI; para a Presidência, acrescenta pontos de condução. Use até 3 dias antes de cada reunião.
---

# Briefing de reunião

## Como usar
```bash
node skills/cmcti-briefing/scripts/briefing.js --numero 92
node skills/cmcti-briefing/scripts/briefing.js --numero 92 --instituicao CPqD
node skills/cmcti-briefing/scripts/briefing.js --reuniao reuniao-091 --papel presidencia --data 2026-12-01
```

## O que traz
- Pauta registrada ou, se a reunião ainda não foi registrada, os itens fixos esperados.
- Para cada item: até 3 registros anteriores relacionados (deliberações, projetos, documentos, propostas), com link.
- Ata a aprovar: link para leitura ou aviso de que ainda não está no acervo.
- Encaminhamentos em aberto na data, com atrasados primeiro; com `--instituicao`, os que citam a instituição como responsável.
- Presidência: quórum (a confirmar no regimento), itens que pedem decisão e encaminhamentos atrasados para cobrar.

## Regras
- A posição em cada item é da instituição do conselheiro: o briefing organiza fatos, não recomenda voto.
- A instituição é identificada pela sigla ou pelo nome do mapa do ecossistema, nunca por pessoa.
- Material interno da instituição pode ser usado na sessão do conselheiro, mas não entra na plataforma.
- Autonomia 0. A saída passa pelos guardiões LGPD e de fontes.
