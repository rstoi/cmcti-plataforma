---
name: cmcti-projeto-estrategico
description: Estrutura e acompanha projetos estratégicos do PECTI 2026-2028 por Grupo de Trabalho usando o modelo de formulário do CMCTI (problema, público impactado, projeto, recursos, indicadores e cronograma, caráter estruturante) e registra o status em data/projetos.json. Use para propor um projeto, atualizar status para a reunião ("5 minutos por GT") ou alinhar com o Programa ELI.
---

# Projetos estratégicos do PECTI 2026-2028

## Contexto
O PECTI 2026-2028 tem seis objetivos específicos, cada um com um GT: Engajamento e Pertencimento, Visibilidade Global,
Talentos do Futuro, Governança Eficaz, Integração em Rede e Empreendedorismo Deeptech. Os projetos foram apresentados
na 86ª reunião (22/05/2026) e, desde agosto de 2026, são realinhados com o Programa ELI (Sebrae-SP), sem frentes paralelas.

## Modelo do formulário (campos)
1. **Problema / dor** que o projeto resolve
2. **Parte do ecossistema impactada** (público)
3. **Projeto**: o que será feito
4. **Recursos necessários** (pessoas, parceiros, financiamento: Fundo Municipal de Inovação, editais etc.)
5. **Indicadores e cronograma** (marcos com data)
6. **Caráter estruturante**: por que muda o ecossistema de forma duradoura

## Como usar
```bash
# gerar o formulário em branco (Markdown) para um GT
node skills/cmcti-projeto-estrategico/scripts/projeto.js modelo --gt talentos-futuro > proposta.md
# atualizar situação e marcos de um projeto existente
node skills/cmcti-projeto-estrategico/scripts/projeto.js status --id hackathon --situacao em_estruturacao --marco "Edital publicado em 03/2027"
# relatório de 5 minutos por GT para a reunião
node skills/cmcti-projeto-estrategico/scripts/projeto.js relatorio
```
Situações válidas: `proposto`, `em_estruturacao`, `em_execucao`, `concluido`, `suspenso`.

## Regras
- O registro público tem só informação institucional. Lideranças aparecem pela instituição, não pelo nome.
- Orçamentos de empresas, propostas comerciais e dados de beneficiários **não** entram.
