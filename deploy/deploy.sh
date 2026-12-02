#!/usr/bin/env bash
# Despliega (o actualiza) el blog en la instancia. Se puede ejecutar las veces que haga falta.
#
# Primera vez: crea .env.prod con secretos aleatorios. El dominio, si no se indica, se arma
# con la IP pública de la instancia usando sslip.io (p. ej. 3-91-20-5.sslip.io), que sirve
# para obtener HTTPS sin comprar un dominio.
#   ./deploy/deploy.sh                                   # dominio automático con sslip.io
#   SITE_DOMAIN=blog.midominio.com ./deploy/deploy.sh    # dominio propio (registro A → IP)
# Actualizar tras un git pull:  ./deploy/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."

ENV_FILE=.env.prod
COMPOSE=(docker compose -f docker-compose.prod.yml --env-file "$ENV_FILE")
rand() { python3 -c "import secrets; print(secrets.token_urlsafe($1))"; }
randhex() { python3 -c "import secrets; print(secrets.token_hex($1))"; }

public_ip() {
  # IMDSv2 (metadatos de la instancia EC2)
  local token
  token=$(curl -s -m 3 -X PUT "http://169.254.169.254/latest/api/token" \
    -H "X-aws-ec2-metadata-token-ttl-seconds: 60" || true)
  curl -s -m 3 -H "X-aws-ec2-metadata-token: $token" \
    http://169.254.169.254/latest/meta-data/public-ipv4 || true
}

# ---------- 1. Configuración (.env.prod) ----------
if [ ! -f "$ENV_FILE" ]; then
  if [ -z "${SITE_DOMAIN:-}" ]; then
    ip=$(public_ip)
    [ -n "$ip" ] || { echo "No pude leer la IP pública. Usa: SITE_DOMAIN=tu.dominio ./deploy/deploy.sh"; exit 1; }
    SITE_DOMAIN="${ip//./-}.sslip.io"
  fi
  ADMIN_EMAIL="${ADMIN_EMAIL:-admin@example.com}"
  ADMIN_PASSWORD="${ADMIN_PASSWORD:-$(rand 18)}"
  PG_PASS=$(randhex 24)
  echo "==> Creando $ENV_FILE para https://$SITE_DOMAIN"
  umask 077   # solo el dueño puede leer el archivo de secretos
  cat > "$ENV_FILE" <<EOF
# Generado por deploy/deploy.sh el $(date -u +%F). NO subir a git.
SITE_DOMAIN=$SITE_DOMAIN
PUBLIC_ORIGIN=https://$SITE_DOMAIN
ENVIRONMENT=production

POSTGRES_USER=blog
POSTGRES_PASSWORD=$PG_PASS
POSTGRES_DB=blog
DATABASE_URL=postgresql+psycopg://blog:$PG_PASS@postgres:5432/blog

JWT_SECRET=$(rand 48)
ACCESS_TOKEN_MINUTES=15
REFRESH_TOKEN_DAYS=7
CORS_ORIGINS=["https://$SITE_DOMAIN"]

ADMIN_EMAIL=$ADMIN_EMAIL
ADMIN_PASSWORD=$ADMIN_PASSWORD

GENERATOR_URL=http://generator:8001
METRICS_URL=http://metrics:8000
METRICS_ADMIN_KEY=$(rand 32)
METRICS_IP_SALT=$(rand 32)
METRICS_PUBLIC_URL=https://$SITE_DOMAIN
METRICS_BEACON_KEY=pk_live_blog_$(randhex 16)
METRICS_SITE=blog
METRICS_TIMEZONE=America/Mexico_City

SEED_DEMO=${SEED_DEMO:-false}
CADDY_GLOBAL_OPTIONS=${CADDY_GLOBAL_OPTIONS:-}
EOF
  umask 022
  echo
  echo "  ┌──────────────────────────────────────────────────────────────"
  echo "  │ Acceso al panel:  https://$SITE_DOMAIN/panel"
  echo "  │ Correo:      $ADMIN_EMAIL"
  echo "  │ Contraseña:  $ADMIN_PASSWORD"
  echo "  │ Guárdala ahora (también queda en $ENV_FILE, solo legible por ti)."
  echo "  └──────────────────────────────────────────────────────────────"
  echo
fi

set -a; . "./$ENV_FILE"; set +a

# ---------- 2. Servicios del profesor (no se modifican) ----------
clone() { [ -d "services/$1/.git" ] || git clone --depth 1 "https://github.com/C1-2026-UPCHIAPAS-Aplicaciones-Web/$1" "services/$1"; }
mkdir -p services
clone static-sites-generator
clone metrics-navigation

# ---------- 3. Registro del sitio en metrics-navigation (origen = dominio público) ----------
cat > infra/metrics/bootstrap.prod.yaml <<EOF
# Generado por deploy/deploy.sh para $SITE_DOMAIN
sites:
  - slug: ${METRICS_SITE}
    name: Blog profesional
    type: propia
    timezone: ${METRICS_TIMEZONE}
    retention_events_days: 90
    retention_aggregates_months: 25
    tags: [blog]
    domains:
      - host: $SITE_DOMAIN
        type: propio
        environment: production
        canonical: true
    channels:
      - type: beacon
        origin_mode: exact
        origins: [https://$SITE_DOMAIN]
        environments: [production]
        key_ref: env:BLOG_BEACON_KEY
EOF

# ---------- 4. Construir y levantar ----------
echo "==> Construyendo imágenes y levantando servicios (la primera vez tarda varios minutos)"
"${COMPOSE[@]}" up -d --build --remove-orphans
docker image prune -f >/dev/null

echo "==> Esperando al backend"
ok=false
for _ in $(seq 1 60); do
  if "${COMPOSE[@]}" exec -T backend python -c "import urllib.request; urllib.request.urlopen('http://localhost:8080/health')" 2>/dev/null; then
    ok=true; echo "==> Backend en línea"; break
  fi
  sleep 3
done
if [ "$ok" != true ]; then
  echo "!! El backend no arrancó. Últimas líneas del log:"
  "${COMPOSE[@]}" logs --tail 30 backend
  exit 1
fi
"${COMPOSE[@]}" ps --format "table {{.Service}}\t{{.Status}}"
echo
echo "Sitio:  https://$SITE_DOMAIN"
echo "Panel:  https://$SITE_DOMAIN/panel"
echo "(El certificado HTTPS puede tardar 1-2 minutos la primera vez. Logs: ${COMPOSE[*]} logs -f caddy)"
