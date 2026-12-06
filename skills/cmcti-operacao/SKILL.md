---
name: cmcti-operacao
description: Opera a plataforma aberta do CMCTI em produção — implantação segregada com Docker/nginx/TLS, atualização, backup e restauração, verificação de saúde, rotação de chaves e migração completa para outro ambiente (Prefeitura, CMCTI ou outro operador). Use para implantar, atualizar, diagnosticar ou migrar.
---

# Operação da plataforma

## Arquitetura de implantação
- Contêiner `cmcti-plataforma` (Node.js 24, sem dependências externas). Roda como usuário 10001, com sistema de arquivos **somente leitura**, `cap_drop: ALL`, `no-new-privileges` e limites de memória, CPU e processos.
- Projeto compose **`cmcti`** com rede própria **`cmcti_rede`**. Porta **127.0.0.1:8700**, acessível só pelo nginx local. Não monta `docker.sock`.
- Dados persistentes em `deploy/dados/` (SQLite + backups). Código, dados abertos e acervo vêm do Git (imagem imutável).
- nginx com TLS (Let's Encrypt), HSTS e **log de acesso sem IP**.
- Segredos ficam em `deploy/.env` (600), gerados por `node scripts/gerar-chaves.js`.

## Tarefas
| Tarefa | Comando (no servidor) |
|---|---|
| Instalar ou atualizar | `sudo DOMINIO=<dominio> bash /srv/cmcti/app/deploy/instalar.sh` |
| Saúde | `curl -s http://127.0.0.1:8700/saude` |
| Logs | `cd /srv/cmcti/app/deploy && docker compose logs --tail 100 app` |
| Backup manual | `docker compose exec -T app node scripts/backup.js /dados/backups` |
| Restaurar | `sudo bash deploy/restaurar.sh deploy/dados/backups/cmcti-<data>.db` |
| Exportar para migração | `sudo bash deploy/migrar.sh exportar` |
| Importar no destino | `sudo DOMINIO=<novo> bash deploy/migrar.sh importar cmcti-migracao-<data>.tar.gz` |
| Novo curador | `node scripts/gerar-chaves.js <apelido> curador`; acrescente em `CMCTI_CURADORES` e rode `docker compose up -d` |

## Rotação de chaves
- `CMCTI_SEGREDO_SESSAO`: pode ser trocado a qualquer momento. Derruba as sessões e muda o HMAC de busca de titulares (os contatos antigos continuam legíveis, mas a busca por e-mail só vale para registros novos). Recomendado a cada 12 meses.
- `CMCTI_CHAVE_DADOS`: trocar exige recifrar os contatos. Como os contatos expiram em 90 a 180 dias, o procedimento recomendado é: manter a chave antiga até o último contato expirar, ou exportar, eliminar e recriar. **Nunca perca a chave**: sem ela, os contatos ficam ilegíveis.

## Migração (checklist)
1. Destino com Docker, nginx e certbot, e DNS apontando para ele.
2. `migrar.sh exportar` na origem. Transferir o pacote por canal seguro (contém chaves).
3. `migrar.sh importar` no destino. Validar `/saude`, `/transparencia` (auditoria íntegra) e o login de curadoria.
4. Atualizar `CMCTI_URL_PUBLICA` e o aviso de privacidade (controladora e encarregado).
5. Desligar a origem (`docker compose down`) e **apagar** o pacote e os backups antigos (registrar na auditoria).

## Diagnóstico rápido
- `/saude` com `chave_dev: true` em produção significa que `CMCTI_CHAVE_DADOS` não foi carregada. Corrija o `.env`.
- 502 no nginx: o contêiner está parado. Veja `docker compose ps` e os logs.
- "Origem da requisição não permitida" (403) em formulários: `CMCTI_URL_PUBLICA` diferente do domínio.
