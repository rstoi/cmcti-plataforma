#!/usr/bin/env bash
# Instala/atualiza a plataforma CMCTI num host Linux com Docker e nginx, SEGREGADA de outros sistemas:
#   - diretório próprio /srv/cmcti, usuário de sistema próprio (uid 10001), rede docker própria (cmcti_rede),
#   - projeto compose próprio ("cmcti"), sem docker.sock, sem redes compartilhadas, porta só em 127.0.0.1,
#   - site nginx e certificado TLS próprios, backups próprios.
# Uso: sudo DOMINIO=cmcti.exemplo.org REPO=https://github.com/rstoi/cmcti-plataforma.git bash deploy/instalar.sh
set -euo pipefail
DOMINIO="${DOMINIO:?defina DOMINIO}"
REPO="${REPO:-https://github.com/rstoi/cmcti-plataforma.git}"
RAMO="${RAMO:-main}"
BASE=/srv/cmcti
id cmcti >/dev/null 2>&1 || useradd --system --uid 10001 --home-dir "$BASE" --shell /usr/sbin/nologin cmcti
mkdir -p "$BASE"
if [ -d "$BASE/app/.git" ]; then git -C "$BASE/app" fetch --depth 1 origin "$RAMO" && git -C "$BASE/app" reset --hard "origin/$RAMO"
else git clone --depth 1 --branch "$RAMO" "$REPO" "$BASE/app"; fi
mkdir -p "$BASE/app/deploy/dados/backups"
chown -R 10001:10001 "$BASE/app/deploy/dados"
if [ ! -f "$BASE/app/deploy/.env" ]; then
  echo "Crie $BASE/app/deploy/.env a partir de deploy/.env.exemplo (node scripts/gerar-chaves.js) e rode de novo." >&2
  exit 1
fi
chmod 600 "$BASE/app/deploy/.env"
cd "$BASE/app/deploy"
docker compose up -d --build
# worker opcional do /cmcti no WhatsApp: só sobe se deploy/wa.env existir (fora do git)
if [ -f wa.env ]; then chmod 600 wa.env; mkdir -p dados/wa && chown 10001:10001 dados/wa; docker compose -f compose.yml -f compose.wa.yml up -d wa; fi
# agendador do squad de agentes (rotinas periódicas de leitura; entregas em deploy/dados/agentes)
mkdir -p dados/agentes && chown 10001:10001 dados/agentes
docker compose -f compose.yml -f compose.agentes.yml up -d agentes
for i in $(seq 1 30); do curl -fsS http://127.0.0.1:8700/saude >/dev/null && break; sleep 2; done
curl -fsS http://127.0.0.1:8700/saude
# nginx + TLS
SITE=/etc/nginx/sites-available/cmcti.conf
if [ ! -f /etc/letsencrypt/live/$DOMINIO/fullchain.pem ]; then
  mkdir -p /var/www/certbot
  printf 'server { listen 80; server_name %s; location /.well-known/acme-challenge/ { root /var/www/certbot; } location / { return 503; } }\n' "$DOMINIO" > "$SITE"
  ln -sf "$SITE" /etc/nginx/sites-enabled/cmcti.conf
  nginx -t || { rm -f /etc/nginx/sites-enabled/cmcti.conf; exit 1; }
  systemctl reload nginx
  certbot certonly --webroot -w /var/www/certbot -d "$DOMINIO" --non-interactive --agree-tos --register-unsafely-without-email
fi
# Ativa o site só se a configuração do nginx inteira continuar válida (o nginx é compartilhado com outros sites do host).
INC=/etc/nginx/cmcti-proxy.inc
[ -f "$SITE" ] && cp "$SITE" "$SITE.anterior"
[ -f "$INC" ] && cp "$INC" "$INC.anterior"
install -m 644 "$BASE/app/deploy/nginx/cmcti-proxy.inc" "$INC"
sed "s/DOMINIO/$DOMINIO/g" "$BASE/app/deploy/nginx/cmcti.conf" > "$SITE"
ln -sf "$SITE" /etc/nginx/sites-enabled/cmcti.conf
if ! nginx -t; then
  echo "ERRO: configuração do nginx inválida; revertendo o site cmcti." >&2
  if [ -f "$INC.anterior" ]; then mv "$INC.anterior" "$INC"; fi
  if [ -f "$SITE.anterior" ]; then mv "$SITE.anterior" "$SITE"; else rm -f /etc/nginx/sites-enabled/cmcti.conf; fi
  nginx -t && exit 1
fi
systemctl reload nginx
# backup diário (03:17) do banco da plataforma, com rotação de 14 cópias
cat > /etc/cron.d/cmcti-backup <<CRON
17 3 * * * root cd $BASE/app/deploy && docker compose exec -T app node scripts/backup.js /dados/backups >> /var/log/cmcti-backup.log 2>&1
CRON
echo "OK: https://$DOMINIO"
