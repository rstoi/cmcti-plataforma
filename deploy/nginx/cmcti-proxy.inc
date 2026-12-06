# Repasse ao contêiner da plataforma CMCTI (incluído por cmcti.conf). Instalado em /etc/nginx/cmcti-proxy.inc.
proxy_pass http://127.0.0.1:8700;
proxy_http_version 1.1;
proxy_set_header Connection "";
proxy_set_header Host $host;
# O IP real vem só do nginx; qualquer X-Real-IP/X-Forwarded-For enviado pelo cliente é sobrescrito.
proxy_set_header X-Real-IP $remote_addr;
proxy_set_header X-Forwarded-For $remote_addr;
proxy_set_header X-Forwarded-Proto $scheme;
proxy_connect_timeout 5s;
proxy_send_timeout 15s;
proxy_read_timeout 30s;
proxy_hide_header X-Powered-By;
proxy_buffering on;
proxy_hide_header Strict-Transport-Security;  # o nginx já envia o seu (evita cabeçalho duplicado)
