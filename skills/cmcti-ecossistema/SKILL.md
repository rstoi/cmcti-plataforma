---
name: cmcti-ecossistema
description: Mantém o mapa aberto do ecossistema de inovação de Campinas — cadastra, valida e classifica instituições (ICTs, universidades, órgãos públicos, hubs, aceleradoras, startups, associações) e seu segmento no CMCTI, verificando sites. Use para incluir/corrigir instituições ou gerar listas por tipo/segmento.
---

# Mapa do ecossistema

## Regras
- Só **dados institucionais**: nome, sigla, tipo, segmento no CMCTI (se membro), site oficial, cidade e descrição institucional curta.
- **Nunca** inclua pessoas, e-mails, telefones, faturamento ou informação estratégica de empresas.
- Tipos: `orgao_publico`, `empresa_publica`, `ict`, `universidade`, `ensino_tecnico`, `empresa`, `startup`, `hub`, `parque_tecnologico`, `incubadora`, `aceleradora`, `associacao`, `sindicato`, `fomento`, `outro`.
- Segmentos do CMCTI (Lei nº 14.739/2013, alterada pela Lei nº 16.420/2023; Portaria nº 106075/2026): `poder_publico`, `ict_pesquisa`, `ensino`, `empresarial`, `sociedade_civil`, `convidado`.
- Sempre indique a `fonte` (portaria, ata, site oficial).

## Como usar
```bash
node skills/cmcti-ecossistema/scripts/ecossistema.js incluir --id nova-ict --nome "Nova ICT" --tipo ict --site https://nova.org.br --fonte "site oficial"
node skills/cmcti-ecossistema/scripts/ecossistema.js listar --tipo ict
node skills/cmcti-ecossistema/scripts/ecossistema.js checar-sites      # testa se os sites respondem
```
