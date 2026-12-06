---
name: cmcti-ata
description: Redige a ata de uma reunião do CMCTI no modelo oficial (I. Data e hora; II. Local; III. Presenças; IV. Ordem do dia; V. Deliberações tomadas; VI. Encerramento; VII. Aprovação e assinaturas) a partir de notas, aplica o filtro LGPD e registra os encaminhamentos na plataforma. Use logo após cada reunião.
---

# Ata de reunião do CMCTI

## Modelo oficial (seguido nas atas da 83ª à 89ª)
```
ATA DA NNª REUNIÃO ORDINÁRIA DO CONSELHO MUNICIPAL DE CIÊNCIA, TECNOLOGIA E INOVAÇÃO
I. - DATA E HORA
II. - LOCAL
III. - PRESENÇAS: Lista de presentes anexa.
IV. - ORDEM DO DIA: (itens a, b, c…)
V. - DELIBERAÇÕES TOMADAS: (um parágrafo por item da pauta)
VI. - ENCERRAMENTO
VII. - APROVAÇÃO E ASSINATURAS: Presidente e Secretário(a) Executivo(a)
```

## Como usar
1. Escreva as notas em JSON (um item por ponto da pauta):
```json
{ "numero": 92, "data": "2027-02-26", "hora": "14:00", "local": "PUC-Campinas – MESCLA",
  "pauta": ["Abertura", "Leitura de expediente", "Aprovação da ata da 91ª reunião", "Status Sandbox"],
  "deliberacoes": { "Aprovação da ata da 91ª reunião": "Aprovada por unanimidade.", "Status Sandbox": "Apresentado o status do ciclo II." },
  "encaminhamentos": ["GTs enviam plano de trabalho até 15/03"] }
```
2. Gere a ata:
```bash
node skills/cmcti-ata/scripts/gerar.js notas.json > ata-092.md
node skills/cmcti-ata/scripts/gerar.js notas.json --registrar   # também atualiza data/reunioes.json
```
3. A secretaria executiva revisa, colhe as assinaturas e aprova a ata na reunião seguinte. Depois, publique o PDF/DOCX final com a skill `cmcti-acervo`.

## Regras LGPD para atas
- **Lista de presença** fica anexa e **não é publicada** (tem nome, instituição e às vezes contato).
- Cite pessoas pelo **cargo ou instituição** ("o Vice-Presidente", "a representante do Sebrae"). Nome só para quem fala em função pública relevante (Presidente, Vice-Presidente, Secretários).
- Nunca registre saúde, motivos pessoais de ausência, telefones ou e-mails.
- O script avisa quando encontra dado pessoal ou marca de sigilo.
