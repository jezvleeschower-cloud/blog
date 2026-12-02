# Blog profesional — Aplicaciones Web (UPCHIAPAS 2026)

Estado: **Fases 1-2 completas; Fase 3 parte 1 (posts, etiquetas, media)**.

## Arquitectura
React ──► FastAPI CMS (8080) ──► PostgreSQL
                      ├─► static-sites-generator (8001, Astro)   [fase 4]
                      └─► metrics-navigation (8000)               [fase 4]
El navegador envía eventos directo a metrics-navigation con su `beacon.js`;
el CMS solo *lee* métricas (con `X-Admin-Key`, que nunca llega al navegador).

## Requisitos
Docker + Docker Compose (o Python 3.11+ y PostgreSQL 16 para correr sin Docker).

## Arranque rápido (Docker)
```bash
cp .env.example .env      # edita JWT_SECRET, POSTGRES_PASSWORD y ADMIN_PASSWORD (min. 12 caracteres)
docker compose up --build
```
Esto aplica las migraciones, crea el admin y levanta la API en http://localhost:8080 (docs en `/docs`).

## Arranque local (sin Docker)
```bash
cd backend
python -m venv .venv && source .venv/bin/activate     # Windows: .\.venv\Scripts\activate
pip install -r requirements.txt
cp ../.env.example .env   # ajusta DATABASE_URL a localhost (ver nota)
alembic upgrade head
python -m scripts.seed
uvicorn app.main:app --reload --port 8080
```
Nota: dentro de Docker el host de la BD es `postgres`; fuera de Docker usa `localhost`.

## Pruebas y calidad
```bash
cd backend && pytest -v        # no requiere PostgreSQL (usa SQLite en memoria)
ruff check . && ruff format --check .
```

## Probar la autenticación
```bash
curl -X POST localhost:8080/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"admin@example.com","password":"<tu ADMIN_PASSWORD>"}'
curl localhost:8080/auth/me -H "Authorization: Bearer <access_token>"
```

## Integraciones del profesor (fase 4)
```bash
git submodule add https://github.com/C1-2026-UPCHIAPAS-Aplicaciones-Web/static-sites-generator services/static-sites-generator
git submodule add https://github.com/C1-2026-UPCHIAPAS-Aplicaciones-Web/metrics-navigation services/metrics-navigation
docker compose --profile integrations up --build
```

## Endpoints (hasta ahora)
| Método | Ruta | Acceso |
|---|---|---|
| POST | `/auth/login`, `/auth/refresh` · GET `/auth/me` | — / admin |
| GET/POST | `/admin/posts` (filtros: `q`, `status`, `tag`, `sort`, `order`, `page`, `page_size`) | admin |
| GET/PATCH/DELETE | `/admin/posts/{id}` · POST `/admin/posts/{id}/duplicate` | admin |
| GET/POST | `/admin/tags` · PATCH/DELETE `/admin/tags/{id}` | admin |
| GET/POST | `/admin/media` (multipart `file`) · PATCH/DELETE `/admin/media/{id}` | admin |
| GET | `/public/posts` (`q`, `tag`) · `/public/posts/{slug}` | público |
| GET | `/media/<archivo>` (imágenes subidas) | público |
| GET/POST | `/admin/projects` · POST `/admin/projects/reorder` (ids en el orden deseado) · GET/PATCH/DELETE `/admin/projects/{id}` | admin |
| GET/POST | `/admin/career` (`type`, `q`, `visible`) · GET/PATCH/DELETE `/admin/career/{id}` | admin |
| GET | `/admin/settings` · PUT `/admin/settings/{site\|about\|social\|seo}` | admin |
| PATCH | `/admin/settings/profile` (correo) · POST `/admin/settings/password` — piden la contraseña actual, con límite de intentos | admin |
| GET | `/public/projects` · `/public/career` · `/public/about` | público |
| GET | `/public/search?q=` — buscador global tipo `grep` (publicaciones, proyectos, carrera) con fragmento y posiciones `[inicio, fin)` para resaltar | público |
| GET | `/public/config` — URL del beacon de métricas (sin secretos) | público |
| POST/GET | `/admin/site/builds` · GET `/admin/site/builds/{id}` — compilar un post publicado o una sección (`about`/`projects`/`career`) con Astro; el estado se consulta al generador | admin |
| GET | `/admin/metrics/posts/{id}` — vistas, visitantes únicos, tiempo medio y rebote (el `slug` es el `document_id`) · `/admin/integrations/health` | admin |

Notas de diseño:
- Un post `scheduled` aparece en lo público solo cuando llega su `published_at` (sin tareas en segundo plano).
- El HTML se sanitiza en el servidor con lista blanca (`bleach`, Python puro); `style`, `<script>`, `<iframe>` y `javascript:` se eliminan.
  La alineación/color del editor se expresarán con clases CSS (fase 7).
- Las imágenes se validan por su firma binaria (PNG, JPEG, GIF, WebP; SVG excluido) y máximo 5 MB.
- El borrado de posts es lógico (`deleted_at`).


## Fase 4 · Integraciones (supuestos a confirmar)
Los clientes `httpx` están en `backend/app/integrations/` detrás de interfaces (`SiteGenerator`, `MetricsProvider`), así que los tests usan simulacros y no necesitan red. Los errores de red o de HTTP se traducen a `503`/`502` sin exponer detalles internos.

El contrato (campos `document_id`, `slug`, `canvas_blocks[].block_type/content_payload`, `async_mode`, `GET /api/v1/builds/{id}`) está tomado del `openapi.json` real del generador. **Sigue pendiente de confirmar** el contenido interno de `frozen_template` y de `content_payload`, que el esquema deja como objeto libre: hoy se envía `{"name": "post"|"section"}` y un único bloque `html` con `{"html": ...}`. Todo está en `build_payload` (`static_site_generator.py`).
