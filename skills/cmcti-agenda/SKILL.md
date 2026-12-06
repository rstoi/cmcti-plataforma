---
name: cmcti-agenda
description: Mantém a agenda central do ecossistema de CT&I de Campinas (MVP do GT Engajamento e Pertencimento) — cadastra e valida eventos públicos do CMCTI, da Prefeitura, da Campinas Innovation Week, do Programa ELI e de instituições parceiras, e exporta em iCal/CSV. Use para incluir eventos ou montar a agenda da semana/mês.
---

# Agenda do ecossistema

## Regras
- Só **eventos públicos** (abertos ao ecossistema ou de interesse público). Reuniões internas de empresas não entram.
- Dados do evento: título, início (ISO 8601 com fuso, ex. `2027-03-12T14:00-03:00`), fim, local, organização, categoria (`cmcti`, `gt`, `ecossistema`, `ciw`, `eli`, `capacitacao`, `pmc`), página pública (URL) e gratuidade.
- **Sem** contatos pessoais, links de reunião privada (Teams/Meet) ou listas de inscritos.

## Como usar
```bash
# incluir evento (valida e grava em data/eventos.json)
node skills/cmcti-agenda/scripts/agenda.js incluir --titulo "Demo Day X" --inicio 2027-03-12T14:00-03:00 \
  --local "Prédio do Relógio" --organizador "Hub Y" --categoria ecossistema --url https://exemplo.org/demo --gratuito
# listar próximos 30 dias (texto pronto para newsletter/WhatsApp)
node skills/cmcti-agenda/scripts/agenda.js proximos --dias 30
# exportar iCal
node skills/cmcti-agenda/scripts/agenda.js ics > agenda.ics
```
Na plataforma, qualquer pessoa pode sugerir eventos em `/participar?tipo=evento` (com curadoria), e a agenda pode ser assinada em `/api/v1/agenda.ics`.

## Importar uma agenda pública (iCal)
```bash
# simula primeiro, depois importa (valida esquema e LGPD, ignora duplicados e eventos sem URL pública)
node skills/cmcti-agenda/scripts/agenda.js importar-ics agenda.ics --fonte "Agenda pública de <origem>" --simular
node skills/cmcti-agenda/scripts/agenda.js importar-ics agenda.ics --fonte "Agenda pública de <origem>"
```
Uso típico: integrar a agenda do protótipo **Campinas CT&I Experience** (`https://cmcti.baitaos.com/api/public/agenda-ics`), revisada pelo GT Engajamento e Pertencimento.
