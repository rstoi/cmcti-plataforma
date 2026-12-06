# Operação e migração

## Implantação atual (provisória)
- **Host:** VM da Baita Aceleradora (Ubuntu, Docker, nginx), **segregada** dos sistemas da Baita:
  - diretório `/srv/cmcti`, usuário de sistema `cmcti` (uid 10001);
  - projeto compose `cmcti`, rede `cmcti_rede` (não conectada a outras redes), volume `deploy/dados`;
  - porta 8700 só em 127.0.0.1; site nginx e certificado TLS próprios; log de acesso sem IP;
  - backup diário próprio (`/etc/cron.d/cmcti-backup`), sem mistura com os backups da Baita;
  - nenhum acesso a `docker.sock`, a bancos ou a segredos de outros serviços.
- **Endereço provisório:** `https://cmcti.<ip-com-hifens>.sslip.io`, um nome neutro que resolve para o IP do host sem depender de DNS de terceiros. Deve ser trocado por um domínio institucional quando a PMC ou o CMCTI definirem.

## Instalar ou atualizar
```bash
# no servidor, como root
git clone https://github.com/rstoi/cmcti-plataforma.git /srv/cmcti/app   # só na primeira vez
cd /srv/cmcti/app && node scripts/gerar-chaves.js admin-cmcti admin      # se o host tiver Node; senão rode localmente
cp deploy/.env.exemplo deploy/.env && editor deploy/.env                 # cole as chaves; CMCTI_URL_PUBLICA=https://<dominio>
DOMINIO=<dominio> bash deploy/instalar.sh
```
Para atualizar, rode o `instalar.sh` de novo: ele faz `git pull`, reconstrói a imagem e recarrega o nginx.

## Rotina
| Frequência | Tarefa |
|---|---|
| contínua | CI verde no GitHub; `/saude` respondendo |
| diária | backup automático (14 cópias locais) |
| semanal | fila de curadoria e chamados (`/admin`); SLA de titulares (`skills/cmcti-suporte/scripts/sla.js`) |
| mensal | relatório (`skills/cmcti-relatorio`); atualização da imagem base (`instalar.sh`); conferir `/transparencia` |
| trimestral | teste de restauração de backup; revisão do RIPD; checagem de sites do ecossistema |
| anual | rotação de `CMCTI_SEGREDO_SESSAO`; revisão dos curadores |

Recomendação: copiar os backups para um armazenamento externo **do futuro operador** (ex.: bucket da PMC). Os backups contêm contatos cifrados: a chave fica só no `.env`.

## Migração para outro ambiente
Pré-requisitos no destino: Linux com Docker e nginx, certbot e DNS do novo domínio apontando para o host.

1. **Origem:** `sudo bash /srv/cmcti/app/deploy/migrar.sh exportar` gera `cmcti-migracao-AAAAMMDD.tar.gz` (banco + `.env`) e mostra o SHA-256.
2. Transfira por canal seguro (scp/sftp) e confira o SHA-256.
3. **Destino:** `sudo DOMINIO=<novo-dominio> bash migrar.sh importar cmcti-migracao-AAAAMMDD.tar.gz`.
4. Valide: `/saude` (ok, `chave_dev: false`), `/transparencia` (auditoria íntegra), login de curadoria, um envio de teste.
5. Atualize `CMCTI_URL_PUBLICA` e, em `docs/lgpd/AVISO_DE_PRIVACIDADE.md`, a controladora e o encarregado. Faça commit.
6. **Origem:** `cd /srv/cmcti/app/deploy && docker compose down`; apague `deploy/dados`, os backups e o pacote; remova o site nginx e o cron. Registre a eliminação.

**Ensaio de migração (06/12/2026):** `migrar.sh exportar` gerou o pacote (banco e `.env`). O banco foi restaurado num contêiner isolado `node:24-alpine`, na porta 8799. Resultados no destino: `/saude` ok (versão 1.3.0), auditoria íntegra e a mesma carga da origem (16 reuniões, 39 documentos, 17 projetos, 28 deliberações, 6 propostas, 36 instituições). O pacote e a cópia foram apagados em seguida. Sem o `.env`, o destino sobe com a chave de desenvolvimento e sem curadores, por isso o passo 3 sempre instala o `.env` do pacote.

Alternativas sem Docker: `node src/server.js` com as mesmas variáveis de ambiente (systemd), ou qualquer plataforma de contêiner (Kubernetes, Cloud Run com volume persistente). O app só precisa de um diretório gravável em `CMCTI_DADOS_DIR`.

## Variáveis de ambiente
| Variável | Obrigatória | Descrição |
|---|---|---|
| `CMCTI_CHAVE_DADOS` | sim (produção) | 32 bytes (hex/base64), cifra os contatos |
| `CMCTI_SEGREDO_SESSAO` | sim (produção) | ≥ 32 caracteres, assina sessões e HMAC |
| `CMCTI_CURADORES` | não | `apelido:papel:sha256(token)` separados por vírgula |
| `CMCTI_URL_PUBLICA` | sim | URL pública (verificação de Origin, iCal, OpenAPI) |
| `CMCTI_DADOS_DIR` / `CMCTI_BANCO` | não | local do SQLite (padrão `/dados/cmcti.db`) |
| `CMCTI_PORTA` | não | padrão 8700 |
| `CMCTI_CONFIAR_PROXY` | não | `1` atrás do nginx (usa X-Real-IP só para limitar taxa) |
| `CMCTI_COOKIE_SEGURO` | não | `1` em HTTPS |
| `CMCTI_LOG_ACESSO` | não | `1` registra acessos sem IP |
| `CMCTI_ENCARREGADO` | não | identificação pública do encarregado de dados (LGPD art. 41) |

## Central LGPD (`/lgpd`)
Declarações, atendimento ao titular, checklist automático (também em `/lgpd/checklist.json`), relatório (`/lgpd/relatorio.json`) e trilha de auditoria verificável (`/lgpd/auditoria.json`). Quando o CMCTI ou a PMC designarem o encarregado, defina `CMCTI_ENCARREGADO` no `.env` (ex.: "Nome — cargo — canal oficial") e rode `instalar.sh`: o item correspondente do checklist passa a conforme.
