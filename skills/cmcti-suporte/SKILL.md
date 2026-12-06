---
name: cmcti-suporte
description: Atendimento de suporte e assistência da plataforma do CMCTI e dos pedidos de titulares (LGPD art. 18) — triagem de chamados por categoria, prazos (15 dias para titulares), respostas-modelo, resposta a incidentes de segurança/privacidade (comunicação à ANPD) e verificação de SLA. Use ao tratar a fila de chamados ou um incidente.
---

# Suporte, assistência e direitos dos titulares

## Prazos e prioridades
| Tipo | Prioridade | Prazo de primeira resposta |
|---|---|---|
| Incidente de segurança/privacidade (dado publicado indevidamente) | P0 | imediato: despublicar primeiro, analisar depois |
| Pedido de titular (LGPD) | P1 | até **15 dias** (art. 19, II); o painel marca o que venceu |
| Acesso de curadoria | P2 | 2 dias úteis |
| Suporte e dúvida | P3 | 3 dias úteis |
| Sugestão | P4 | revisão mensal (vira issue pública no GitHub, sem dados pessoais) |

## Pedidos de titulares
- **Acesso, confirmação, portabilidade e informação sobre compartilhamento**: escolha "Atender" no painel. A plataforma gera o pacote de dados do titular para enviar a ele.
- **Eliminação, anonimização, revogação e oposição**: "Atender" elimina os contatos do titular e mantém só o protocolo do pedido, como prova do atendimento.
- **Correção**: corrija o registro e responda.
- Negativas precisam de fundamento legal (ex.: dado não localizado; obrigação legal de guarda).

## Incidentes (plano resumido; o completo está em `docs/lgpd/INCIDENTES.md`)
1. **Conter**: despublicar (reverter commit, remover do acervo, recusar contribuição) e preservar evidências.
2. **Avaliar** o risco: que dados, quantos titulares, por quanto tempo ficaram expostos.
3. **Comunicar** a ANPD e os titulares quando houver risco ou dano relevante, no prazo regulamentar (3 dias úteis, Resolução CD/ANPD nº 15/2024).
4. **Registrar** o incidente (registro interno mantido por 5 anos) e corrigir a causa (regra no filtro LGPD, teste novo).

## Respostas-modelo
- *Recebido:* "Recebemos seu chamado (protocolo X). Retornaremos em até N dias."
- *Titular atendido:* "Seu pedido (protocolo X) foi atendido em DD/MM. Os dados de contato associados foram eliminados / seguem anexos."

## Verificar SLA
```bash
node skills/cmcti-suporte/scripts/sla.js var/cmcti.db
```
