---
name: cmcti-onboarding
description: Assistente do novo conselheiro do CMCTI. Gera o guia de boas-vindas a partir dos dados abertos e das regras confirmadas (o que é o conselho, quem participa, como funcionam as reuniões, GTs e PECTI 2026-2028, as últimas reuniões e os primeiros passos) e o glossário de termos e siglas. Use na posse de novos conselheiros ou quando alguém chegar a um GT.
---

# Onboarding do novo conselheiro

## Como usar
```bash
node skills/cmcti-onboarding/scripts/onboarding.js guia
node skills/cmcti-onboarding/scripts/onboarding.js guia --reunioes 3
node skills/cmcti-onboarding/scripts/onboarding.js glossario
node skills/cmcti-onboarding/scripts/onboarding.js glossario eli
```

## Fontes
- Regras: só as `confirmadas` de `skills/cmcti-normas/parametros.json`, cada uma com o link da fonte. O que depende do regimento interno aparece como "a confirmar".
- Composição: por instituição e segmento (mapa do ecossistema), nunca por pessoa.
- Glossário: `skills/cmcti-onboarding/glossario.json`. Para incluir termo, edite o arquivo e rode as avaliações.

## Regras
- Autonomia 0. A Secretaria Executiva revisa o guia antes de entregá-lo.
- A saída passa pelos guardiões LGPD e de fontes; números sem fonte bloqueiam no modo estrito.
