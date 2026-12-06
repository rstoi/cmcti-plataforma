#!/usr/bin/env bash
# Migração da plataforma CMCTI para outro ambiente (decisão da PMC ou do CMCTI).
#   Origem:  sudo bash deploy/migrar.sh exportar          -> gera cmcti-migracao-AAAAMMDD.tar.gz
#   Destino: sudo DOMINIO=novo.dominio bash deploy/migrar.sh importar cmcti-migracao-*.tar.gz
# O pacote leva o banco (contatos cifrados) e o .env (chaves). Transfira-o por canal seguro e apague depois.
set -euo pipefail
BASE=/srv/cmcti
case "${1:-}" in
  exportar)
    cd "$BASE/app/deploy"
    docker compose exec -T app node scripts/backup.js /dados/backups
    ULT=$(ls -1t dados/backups/cmcti-*.db | head -1)
    PACOTE="$PWD/cmcti-migracao-$(date +%Y%m%d).tar.gz"
    tar -czf "$PACOTE" -C "$(dirname "$ULT")" "$(basename "$ULT")" -C "$PWD" .env
    chmod 600 "$PACOTE"; sha256sum "$PACOTE"
    echo "Pacote: $PACOTE (contém chaves: transfira com segurança e apague após importar)";;
  importar)
    PACOTE="${2:?informe o pacote}"
    TMP=$(mktemp -d); tar -xzf "$PACOTE" -C "$TMP"
    mkdir -p "$BASE/app/deploy/dados" 2>/dev/null || true
    if [ ! -d "$BASE/app/.git" ]; then git clone --depth 1 "${REPO:-https://github.com/rstoi/cmcti-plataforma.git}" "$BASE/app"; fi
    install -m 600 "$TMP/.env" "$BASE/app/deploy/.env"
    mkdir -p "$BASE/app/deploy/dados"
    cp "$TMP"/cmcti-*.db "$BASE/app/deploy/dados/cmcti.db"
    chown -R 10001:10001 "$BASE/app/deploy/dados"
    rm -rf "$TMP"
    DOMINIO="${DOMINIO:?defina DOMINIO}" bash "$BASE/app/deploy/instalar.sh";;
  *) echo "uso: migrar.sh exportar | importar <pacote>"; exit 2;;
esac
