---
name: cmcti-ciclo-reuniao
description: Coordenador do squad de agentes do CMCTI. Monta o cronograma do ciclo de uma reunião ordinária (D-20 a D+30), com o agente, a entrega, o responsável humano e o comando de cada passo, e mostra a situação do ciclo a partir dos dados abertos (pauta registrada, deliberações, ata no acervo, encaminhamentos atrasados). Use ao planejar a próxima reunião ou ao cobrar pendências do ciclo.
---

# Ciclo da reunião (Coordenador do squad)

## Como usar
```bash
# cronograma da próxima reunião (número = última + 1, se não informado)
node skills/cmcti-ciclo-reuniao/scripts/ciclo.js cronograma --data 2027-02-26
# situação do ciclo numa data
node skills/cmcti-ciclo-reuniao/scripts/ciclo.js situacao --data 2026-12-04 --hoje 2026-12-06
```

## Passos do ciclo
| Passo | Agente | Entrega | Responsável |
|---|---|---|---|
| D-20 | Coordenador | Encaminhamentos vencendo e pedidos de pauta | Secretaria Executiva |
| D-15 | Pauta e convite | Minuta de pauta e convite | Presidência aprova |
| D-10 | Normas e regimento | Checagem do prazo de convocação e do quórum | Secretaria Executiva |
| D-7 | PECTI (por GT) | Situação de cada GT | Coordenações dos GTs |
| D-3 | Assistentes individuais | Briefings | Cada pessoa |
| D0 | Ata e deliberações | Estrutura de notas | Secretaria Executiva |
| D+3 | Ata e deliberações | Minuta de ata e encaminhamentos | Secretaria Executiva |
| D+5 | Comunicação | Nota pública | Presidência aprova |
| D+30 | Acervo | Ata aprovada publicada | Plenário aprova; curadoria publica |

## Regras
- Só os passos que deixam rastro nos dados abertos (pauta registrada, deliberações, ata no acervo) podem aparecer como **ATRASADO**. Os demais aparecem como "prazo passou (confirmar com o responsável)", porque o agente não tem como saber.
- A saída passa pelos guardiões LGPD e de fontes. Para reunião futura, o número dela é aceito como planejado.
- O agente não convoca, não envia mensagens e não publica: só organiza e cobra. Autonomia 1 (rascunho).
