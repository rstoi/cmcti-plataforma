---
name: cmcti-fontes
description: Guardião de fontes do squad de agentes do CMCTI. Confere se um texto (minuta de ata, relatório, nota, briefing, resposta ao cidadão) cita reuniões, datas, atos normativos e registros que existem nos dados abertos, aponta divergências e números sem fonte, e encontra a fonte pública de um tema. Use antes de entregar qualquer texto que afirme fatos sobre o conselho.
---

# Verificador de fontes

Guardião transversal: **nenhum agente do squad afirma fato sem fonte**. Esta skill não usa rede nem IA. Ela confere o texto contra `data/*.json` (reuniões, documentos, deliberações, projetos e propostas).

## Quando usar
- Antes de entregar minuta de ata, pauta, relatório, nota pública, briefing ou resposta do assistente do cidadão.
- Para responder "de onde vem isso?": `citar` devolve a fonte com link da plataforma e a origem oficial.

## Como usar
```bash
# conferir um texto (arquivo ou entrada padrão)
node skills/cmcti-fontes/scripts/fontes.js verificar minuta.md
node skills/cmcti-fontes/scripts/fontes.js verificar minuta.md --estrito   # avisos também reprovam
node skills/cmcti-fontes/scripts/fontes.js verificar minuta.md --json
# achar a fonte de um tema
node skills/cmcti-fontes/scripts/fontes.js citar sandbox regulatório --limite 5
```

## O que é conferido
| Verificação | Resultado |
|---|---|
| "NNª reunião" existe em `data/reunioes.json` | ✓ com link, ou ✗ erro |
| data citada na mesma frase coincide com a da reunião | ✗ "data divergente" |
| "ata da NNª" está no acervo | ! aviso se faltar ou se não estiver publicada |
| Lei, Decreto e Portaria nº X/AAAA estão no catálogo | ✓ com link, ou ! aviso |
| identificadores dos dados abertos (`e091-…`, `ata-089`) existem | ✓ ou ✗ |
| porcentagens, valores e quantidades sem link nem referência | ! "número sem fonte" |

Código de saída: `1` se houver erro, ou aviso com `--estrito`. Use-o para bloquear a entrega.

## Regras para o agente que usa esta skill
1. **Erro (✗) bloqueia a entrega.** Corrija o texto pela fonte; não "ajuste" a fonte ao texto.
2. **Aviso (!)** pede uma de três ações: incluir o link oficial, retirar a afirmação ou marcá-la como "a confirmar com a Secretaria Executiva".
3. Se `citar` não achar nada, **não afirme**. Registre a lacuna (ex.: ata ainda não disponível) e indique o canal para obtê-la.
4. A ausência de erro não prova que o texto está certo. A skill confere referências, não interpretações. Deliberações continuam sendo revisadas por uma pessoa.

## Ficha do agente
- **Camada:** guardião transversal. **Autonomia:** 0 (consulta) — só aponta, nunca altera o texto.
- **Responsável humano:** quem assina a entrega (Secretaria Executiva, coordenação de GT, curadoria).
