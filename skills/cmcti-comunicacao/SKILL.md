---
name: cmcti-comunicacao
description: Agente de comunicação do CMCTI. Gera, a partir dos dados abertos, a nota pública pós-reunião, o resumo em linguagem simples, o resumo em inglês (para o GT Visibilidade Global) e o boletim da agenda e dos prazos do conselho. Toda saída passa pelos guardiões LGPD e de fontes e sai como minuta para aprovação da Presidência. Use depois de cada reunião ou para o boletim periódico.
---

# Comunicação

## Como usar
```bash
node skills/cmcti-comunicacao/scripts/comunicacao.js nota --reuniao reuniao-091
node skills/cmcti-comunicacao/scripts/comunicacao.js simples --reuniao reuniao-091
node skills/cmcti-comunicacao/scripts/comunicacao.js en --reuniao reuniao-091
node skills/cmcti-comunicacao/scripts/comunicacao.js boletim --de 2026-12-06 --dias 30
```

## O que entra
- Só o que está nos dados abertos: reunião (data, local, pauta), deliberações, informes e encaminhamentos (com responsável **institucional** e prazo), agenda pública.
- O resumo em inglês mantém os títulos dos itens em português, marcados com "(pt)", para não traduzir errado um ato do conselho. A tradução final é revisada por uma pessoa.

## Vedações
- Não publica em redes sociais nem envia e-mail: entrega minuta. Autonomia 1.
- Não usa imagem nem nome de pessoas; não atribui falas.
- Se a reunião não tem deliberações registradas, a nota diz isso em vez de inventar conteúdo.
- Entrega bloqueada pelos guardiões (código 1) não deve ser usada.
