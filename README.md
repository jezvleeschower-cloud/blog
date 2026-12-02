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
Esto aplica las migraciones, crea el admin y levanta:
- **Sitio público** (React): http://localhost:5173
- **Panel de administración**: http://localhost:5173/panel (correo y contraseña del admin del `.env`)
- **API**: http://localhost:8080 (docs en `/docs`)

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

## Frontend en desarrollo (sin Docker)
```bash
cd frontend
npm install
npm run dev        # http://localhost:5173 — reenvía /public, /media, /auth y /admin al backend :8080
npm run build      # comprobación de tipos + build de producción
```
Vistas públicas: `/` (blog con búsqueda, etiquetas y paginación), `/blog/:slug`, `/proyectos`, `/carrera`, `/sobre-mi` y `/grep` (atajo de teclado `/`).
El HTML de cada post se vuelve a sanear en el navegador con DOMPurify y el código se resalta con highlight.js (carga diferida).

### Panel (`/panel`)
Se carga como módulo aparte (los visitantes no lo descargan). Vistas: Métricas, Posts, Proyectos, Carrera, Etiquetas, Media y Ajustes (sitio, sobre mí, redes, SEO, cuenta y generación del sitio estático).
- Sesión: access token solo en memoria; refresh token en `sessionStorage` (se borra al cerrar la pestaña). Ante un 401 se renueva una vez y se reintenta.
- Formularios con React Hook Form + Zod, avisos con `sonner`, confirmación antes de borrar.
- Posts: tabla con búsqueda, filtros por estado/etiqueta, orden, paginación y acciones masivas (publicar, borrador, eliminar). `Ctrl+S` guarda.
- Buscador rápido `Ctrl+K`; barra lateral contraíble (se recuerda) y menú móvil.
- Gráficas en SVG propio con paleta validada para daltonismo en modo claro y oscuro, tooltip y vista de tabla.

### Editor de posts (TipTap)
- WYSIWYG con barra fija: deshacer/rehacer, párrafo y H1–H4, negrita, cursiva, subrayado, tachado, código en línea, color de texto, resaltado, listas (viñetas, numeradas y de tareas), alineación, cita, bloque de código con resaltado (lowlight), enlace, imagen, tabla, línea horizontal y quitar formato. Contador de palabras y caracteres.
- Atajos: `Ctrl+B/I/U`, `Ctrl+Shift+S` (tachado), `Ctrl+E` (código), `Ctrl+K` (enlace), `Ctrl+Shift+L/E/R/J` (alineación), `Ctrl+Alt+1…4` (títulos), `Ctrl+S` (guardar) y atajos Markdown (`## `, `- `, `1. `, `[ ] `, `> `, ` ``` `).
- Imágenes: desde Media (elegir o subir) o pegando/arrastrando un archivo, que se sube a Media automáticamente.
- Se guarda el documento en JSON (`content`) para editarlo sin pérdidas y el HTML (`content_html`) para el sitio público, saneado en el servidor y otra vez en el navegador.
- Como el backend no permite `style`, la alineación, el color y el resaltado se guardan como **clases** de una paleta fija (`text-center`, `tc-red`, `hl-yellow`); cualquier otro valor se descarta.
- Enlaces: solo `http(s)`, `mailto:` y rutas internas.
- **Autoguardado** cada 4 s sin cambios, solo para borradores ya guardados una vez (un post publicado se guarda a mano para no publicar cambios a medias). Lo que se escribe durante un guardado no se pierde.
- El editor se descarga solo al abrir un post (chunk aparte).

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
| GET | `/public/config` — URL, clave **pública** y sitio del beacon de métricas (sin secretos) | público |
| POST/GET | `/admin/site/builds` · GET `/admin/site/builds/{id}` — compilar un post publicado o una sección (`about`/`projects`/`career`) con Astro; el estado se consulta al generador | admin |
| GET | `/admin/metrics/overview?from=&to=&granularity=day\|hour` — totales, serie temporal, páginas y posts más vistos, origen del tráfico (por defecto 30 días; por hora ≤ 7 días) | admin |
| GET | `/admin/metrics/posts/{id}` — tráfico de la ruta `/blog/<slug>` con los mismos filtros · `/admin/integrations/health` | admin |

Notas de diseño:
- Un post `scheduled` aparece en lo público solo cuando llega su `published_at` (sin tareas en segundo plano).
- El HTML se sanitiza en el servidor con lista blanca (`bleach`, Python puro); `style`, `<script>`, `<iframe>` y `javascript:` se eliminan.
  La alineación/color del editor se expresarán con clases CSS (fase 7).
- Las imágenes se validan por su firma binaria (PNG, JPEG, GIF, WebP; SVG excluido) y máximo 5 MB.
- El borrado de posts es lógico (`deleted_at`).


## Métricas (beacon)
El frontend envía `PAGEVIEW` en cada cambio de ruta y `ENGAGEMENT` (tiempo y scroll) al salir, con el mismo formato que el `beacon.js` oficial, a `POST /v1/collect` del servicio de métricas. Respeta Do Not Track / GPC.
El sitio `blog` y su canal se registran con `infra/metrics/bootstrap.yaml`, que docker-compose monta en el contenedor (no se modifica el repo del profesor). Solo se aceptan eventos desde `http://localhost:5173`.
El panel lee las métricas con la consulta GraphQL `trafico` (`POST /v1/query`), que calcula sobre los eventos reales; las variables (sitio, fechas, ruta) se envían como variables GraphQL, nunca concatenadas. No se usa `GET /api/v1/documents/{id}/metrics`: devuelve **números fijos de ejemplo**.
Las fechas del panel se interpretan en `METRICS_TIMEZONE` (por defecto `America/Mexico_City`). El servicio no ofrece dispositivos ni tiempo de lectura en esa consulta, así que el panel no los muestra.

## Fase 4 · Integraciones
Los clientes `httpx` están en `backend/app/integrations/` detrás de interfaces (`SiteGenerator`, `MetricsProvider`), así que los tests usan simulacros y no necesitan red. Los errores de red o de HTTP se traducen a `503`/`502` sin exponer detalles internos.

Contrato verificado con compilaciones reales: `canvas_blocks[].block_type` es un enum (`HEADING`, `PARAGRAPH`, `CODE`, `IMAGE`, `SECTION`, `QUOTE`) y los tipos desconocidos se descartan en silencio. Se envía un solo bloque `PARAGRAPH` con `{"text": <HTML saneado>}`. `frozen_template` solo lo usa Quarto. Todo está en `build_payload` (`static_site_generator.py`).
