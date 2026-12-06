---
name: cmcti-articulacao
description: Agente de articulação do CMCTI com a Prefeitura, o Programa ELI e o fomento. Gera a matriz de alinhamento entre os projetos do PECTI 2026-2028, as ações do Plano de Ação do Programa ELI e as políticas municipais (Fundo Municipal de Inovação, Sandbox), lista as entregas do ELI que precisam passar pelo CMCTI e monta o boletim de fomento com portais oficiais e editais cadastrados com fonte. Use no realinhamento PECTI × ELI e para orientar os GTs sobre financiamento.
---

# Articulação PMC, Programa ELI e fomento

## Como usar
```bash
node skills/cmcti-articulacao/scripts/articulacao.js matriz
node skills/cmcti-articulacao/scripts/articulacao.js matriz --gt talentos-futuro
node skills/cmcti-articulacao/scripts/articulacao.js cmcti
node skills/cmcti-articulacao/scripts/articulacao.js fomento --gt empreendedorismo-deeptech
```

## Parâmetros (`parametros.json`)
- `correspondencias`: projeto do PECTI → ações e KRs do Plano de Ação do ELI, lidas no texto do plano (`eli-plano-de-acao`). `grau`: `explicita` (o plano cita o tema ou o PECTI) ou `tematica` (mesma frente, sem citação). **Revise quando sair o plano final do ELI.**
- `eli_passa_pelo_cmcti`: ações do ELI que pedem validação ou submissão ao CMCTI.
- `politicas_municipais`: atos (lei, decreto) ligados a projetos.
- `fomento_portais`: portais oficiais por GT. `editais`: só editais com URL oficial, prazo e GTs. **O agente não lista edital sem fonte.**

## Regras
- Projeto sem correspondência aparece como tal: é candidato a pauta no realinhamento, não um erro a esconder.
- Autonomia 0 (consulta). A priorização é da Diretoria Executiva e das coordenações dos GTs.
