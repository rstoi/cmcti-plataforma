#!/usr/bin/env bash
# Restaura um backup do banco. Uso: sudo bash deploy/restaurar.sh /srv/cmcti/app/deploy/dados/backups/cmcti-XXXX.db
set -euo pipefail
ARQ="${1:?informe o arquivo de backup}"
cd /srv/cmcti/app/deploy
docker compose stop app
cp dados/cmcti.db "dados/cmcti.db.antes-restauracao-$(date +%Y%m%d%H%M%S)" 2>/dev/null || true
rm -f dados/cmcti.db-wal dados/cmcti.db-shm
cp "$ARQ" dados/cmcti.db && chown 10001:10001 dados/cmcti.db
docker compose start app
sleep 3 && curl -fsS http://127.0.0.1:8700/saude
