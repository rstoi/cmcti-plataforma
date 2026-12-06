# Plano de resposta a incidentes de segurança e privacidade

## Classificação
- **P0:** dado pessoal ou informação sigilosa publicada; vazamento do banco ou do `.env`; comprometimento do host.
- **P1:** falha de controle sem exposição confirmada (ex.: filtro LGPD contornado, curador indevido).
- **P2:** indisponibilidade ou degradação.

## Procedimento P0
1. **Conter (até 1 h):** despublicar (recusar a contribuição, remover do acervo, reverter o commit e reimplantar). Se houver suspeita no host, `docker compose down` e trocar as chaves.
2. **Preservar evidências:** cópia da auditoria e dos logs; anotar a linha do tempo.
3. **Avaliar:** quais dados, quantos titulares, quanto tempo de exposição, se houve indexação externa (pedir remoção de cache aos buscadores).
4. **Comunicar:** à ANPD e aos titulares, quando houver risco ou dano relevante, em até **3 dias úteis** (Resolução CD/ANPD nº 15/2024), pelo formulário da ANPD, com natureza dos dados, titulares, medidas e riscos. Informar a Diretoria do CMCTI e a SMDETI.
5. **Corrigir a causa:** regra nova no filtro (`src/lib/lgpd.js`) e **teste de regressão**.
6. **Registrar:** incidente, decisões e comunicações, guardados por 5 anos.

## Contatos
Canal de notificação: [Suporte](/suporte), categoria "Incidente", ou o repositório (ver `SECURITY.md`) para falhas técnicas.
