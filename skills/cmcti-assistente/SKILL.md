---
name: cmcti-assistente
description: Monta o pacote de instruções de qualquer agente do squad do CMCTI a partir do registro skills/squad.json — missão, responsável humano, nível de autonomia, vedações, skills com comandos e guardiões obrigatórios — para carregar num assistente de IA compatível ou para uma pessoa seguir sem IA. Use para ativar o assistente de um papel (Presidência, Secretaria Executiva, coordenação de GT, conselheiro, novo conselheiro, curador, Encarregado LGPD, operação).
---

# Pacotes dos agentes

## Como usar
```bash
node skills/cmcti-assistente/scripts/assistente.js listar
node skills/cmcti-assistente/scripts/assistente.js pacote --agente assistente-conselheiro
node skills/cmcti-assistente/scripts/assistente.js pacote --agente assistente-secretaria --json
```

## Como o pacote funciona
- Primeiro, as regras fixas: a IA assessora e o conselho decide, mais as vedações gerais e as específicas do agente.
- Depois vêm as skills do papel, com a descrição e os comandos de exemplo tirados do `SKILL.md`.
- Por fim, os guardiões obrigatórios: `cmcti-fontes` e `cmcti-lgpd-verificador`.
- O pacote é gerado do registro. Para mudar um agente, edite `skills/squad.json`, e não o pacote. Os testes conferem o registro.
- O guardião LGPD confere o próprio pacote antes da saída.

## Regras
- O assistente roda no ambiente de quem o usa. Os documentos internos dessa pessoa ou da instituição dela ficam na sessão e não voltam para a plataforma.
- Esta skill tem autonomia 0: só gera texto.
