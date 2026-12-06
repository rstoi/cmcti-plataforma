---
name: cmcti-normas
description: Agente de normas e regimento do CMCTI. Consulta o marco legal (leis, decreto e portaria) e as regras de funcionamento do conselho (natureza, mandato, composição, diretoria, convocação, atas, GTs), separando o que está confirmado com fonte do que aguarda o regimento interno, e checa a antecedência de uma convocação. Use antes de convocar, ao preparar a condução de uma reunião ou para responder dúvidas de funcionamento. Não é parecer jurídico.
---

# Normas e regimento

## Como usar
```bash
node skills/cmcti-normas/scripts/normas.js consultar mandato
node skills/cmcti-normas/scripts/normas.js consultar            # todas as regras
node skills/cmcti-normas/scripts/normas.js marco-legal
node skills/cmcti-normas/scripts/normas.js lacunas              # o que falta confirmar
node skills/cmcti-normas/scripts/normas.js checar-convocacao --reuniao-em 2027-02-26 --convite-em 2027-02-20
```

## Onde estão as regras
`skills/cmcti-normas/parametros.json`. Cada regra tem `situacao`:
- `confirmada`: tem fonte pública ou ata (campo `fonte` = id dos dados abertos);
- `a_confirmar`: depende do regimento interno ou do texto integral das leis. A saída marca "A CONFIRMAR" e o agente **nunca** a trata como certa.

Quando o regimento chegar: atualize as regras (`quorum`, `votacao`, `suplencia`, `convocacao-prazo` com `valor_dias`), mude a situação para `confirmada`, aponte a fonte (id do documento no acervo) e registre a mudança no `CHANGELOG.md`.

## Regras do agente
1. Consulta informativa, **não é parecer jurídico**. Dúvidas vão à Presidência, à Secretaria Executiva e, se preciso, à Procuradoria do Município.
2. Sem fonte, sem regra: tema não cadastrado responde "não presuma; consulte o regimento".
3. Autonomia 0 (consulta). Não convoca e não altera documentos.
