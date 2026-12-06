---
name: cmcti-pauta-convite
description: Prepara a pauta e o convite de uma reunião ordinária do CMCTI no padrão usado pela secretaria executiva (abertura, expediente, aprovação da ata anterior, boas-vindas da anfitriã, pauta temática, outros assuntos) e cadastra a reunião e o evento na plataforma. Use ao planejar a próxima reunião.
---

# Pauta e convite de reunião do CMCTI

## Padrão observado (2026)
- Reuniões ordinárias **presenciais**, normalmente **sexta-feira às 14h** (14h–17h), **itinerantes**: cada uma acontece numa instituição-membro (a anfitriã), que se apresenta no início.
- Pauta-padrão:
  1. Abertura
  2. Leitura de expediente
  3. Aprovação da ata da reunião anterior
  4. Boas-vindas e apresentação da instituição anfitriã
  5. Itens temáticos (ex.: status dos projetos estratégicos do PECTI, 5 min por GT; status do Sandbox Regulatório; Programa ELI)
  6. Outros assuntos
- O convite pede **confirmação de presença** (titular ou suplente) e informa endereço e orientações de acesso.

## Como usar
```bash
node skills/cmcti-pauta-convite/scripts/gerar.js --numero 92 --data 2027-02-26 --hora 14:00 \
  --local "Auditório X" --endereco "Rua Y, 100 - Campinas" --anfitria puc-campinas \
  --item "Status dos projetos estratégicos do PECTI 2026-2028 (5 minutos por GT)" \
  --item "Status do Sandbox Regulatório" --salvar
```
- Imprime o **convite** (texto pronto para e-mail) e a **pauta** em Markdown.
- Com `--salvar`, inclui a reunião (`situacao: prevista`) em `data/reunioes.json` e o evento em `data/eventos.json`, validados.

## Boas práticas
- Não ponha links privados (Teams, formulários internos) nem contatos pessoais no convite publicado. Use "confirmar presença com a secretaria executiva".
- Para mudar data ou local, atualize o registro (`situacao: adiada` ou o novo local) e mande uma errata.
- Depois da reunião, use a skill `cmcti-ata`.
