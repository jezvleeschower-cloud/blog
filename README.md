# Blog profesional de carrera — Aplicaciones Web (UPCHIAPAS 2026)

Blog personal donde un desarrollador presenta su trayectoria: publicaciones, proyectos, carrera y perfil.
Incluye un **CMS propio** (FastAPI + PostgreSQL) con panel de administración, editor WYSIWYG, métricas reales
de navegación y generación de una versión estática del sitio, integrando los dos servicios del profesor:
[`static-sites-generator`](https://github.com/C1-2026-UPCHIAPAS-Aplicaciones-Web/static-sites-generator) y
[`metrics-navigation`](https://github.com/C1-2026-UPCHIAPAS-Aplicaciones-Web/metrics-navigation).

**Documentación:** [API](docs/API.md) · [Figma](https://www.figma.com/design/QUCJw8oZ3izXPaOmMagzG3) · repos separados: [blog-api](https://github.com/jezvleeschower-cloud/blog-api) y [blog-frontend](https://github.com/jezvleeschower-cloud/blog-frontend)

| Blog | Publicación |
|---|---|
| ![Blog](docs/capturas/blog.png) | ![Publicación](docs/capturas/post.png) |
| **grep** | **Login del panel** |
| ![grep](docs/capturas/grep.png) | ![Login](docs/capturas/login.png) |

---

## Contenido
1. [Arquitectura](#arquitectura)
2. [Requisitos](#requisitos)
3. [Instalación y arranque](#instalación-y-arranque)
4. [Credenciales de prueba y datos de ejemplo](#credenciales-de-prueba-y-datos-de-ejemplo)
5. [Variables de entorno](#variables-de-entorno)
6. [Comandos](#comandos)
7. [Estructura de carpetas](#estructura-de-carpetas)
8. [Modelo de datos](#modelo-de-datos)
9. [API](#api)
10. [Funcionalidades](#funcionalidades)
11. [Integraciones del profesor](#integraciones-del-profesor)
12. [Seguridad](#seguridad)
13. [Pruebas](#pruebas)
14. [Limitaciones conocidas](#limitaciones-conocidas)

---

## Arquitectura

```mermaid
flowchart LR
    V[Navegador<br/>visitante] -->|HTML/JS| N
    A[Navegador<br/>admin /panel] -->|HTML/JS| N
    subgraph frontend [frontend :5173]
      N[nginx<br/>SPA React + CSP]
    end
    N -->|/public /media /auth /admin| B
    subgraph cms [CMS propio]
      B[FastAPI :8080<br/>routers → servicios → repositorios] --> P[(PostgreSQL)]
    end
    B -->|POST /api/v1/pages<br/>GET /api/v1/builds/id| G[static-sites-generator :8001<br/>Astro]
    B -->|GraphQL trafico<br/>X-Admin-Key| M[metrics-navigation :8000]
    M --> MG[(MongoDB)]
    V -.->|beacon POST /v1/collect<br/>clave pública| M
```

- El **CMS es el centro**: guarda todo en PostgreSQL y habla con el generador y con el servicio de métricas mediante
  clientes `httpx` con timeouts y manejo de errores (`backend/app/integrations/`), detrás de interfaces para poder
  simularlos en las pruebas.
- El navegador envía los eventos de navegación **directamente** al servicio de métricas con una clave pública;
  el CMS solo **lee** métricas con la clave de administración, que nunca sale del backend.
- El frontend es una sola SPA (React + Vite). El panel `/panel` y el editor se cargan bajo demanda: los visitantes
  no descargan su código.

| Capa | Tecnología |
|---|---|
| Backend | Python 3.12, FastAPI, SQLAlchemy 2, Alembic, Pydantic v2, argon2, PyJWT, bleach, httpx |
| Base de datos | PostgreSQL 16 |
| Frontend | React 19, Vite, React Router, TanStack Query, React Hook Form + Zod, TipTap 3, DOMPurify, highlight.js |
| Infraestructura | Docker Compose, nginx, Caddy (HTTPS) · AWS EC2 |
| Pruebas | pytest (87), Vitest + Testing Library (37) |

## Requisitos
- **Docker** y **Docker Compose** (recomendado), o bien Python 3.12+, Node 22+ y PostgreSQL 16.
- Para las integraciones: los repositorios del profesor clonados en `services/` (ver abajo).

## Instalación y arranque

```bash
git clone https://github.com/jezvleeschower-cloud/blog.git && cd blog
cp .env.example .env        # en PowerShell: Copy-Item .env.example .env
```

Edita `.env` (al menos `JWT_SECRET`, `POSTGRES_PASSWORD` + `DATABASE_URL` y `ADMIN_PASSWORD`). Para generar un secreto:

```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Clona los servicios del profesor (no se modifican; se usan como servicios externos):

```bash
git clone https://github.com/C1-2026-UPCHIAPAS-Aplicaciones-Web/static-sites-generator services/static-sites-generator
git clone https://github.com/C1-2026-UPCHIAPAS-Aplicaciones-Web/metrics-navigation services/metrics-navigation
```

Levanta **todo** con un comando:

```bash
docker compose --profile integrations up -d --build
```

| Servicio | URL |
|---|---|
| Sitio público | http://localhost:5173 |
| Panel de administración | http://localhost:5173/panel |
| API + documentación OpenAPI | http://localhost:8080/docs |
| Generador de sitios | http://localhost:8001/health |
| Servicio de métricas | http://localhost:8000/health |

Al arrancar, el backend aplica las migraciones (`alembic upgrade head`) y crea el administrador (`scripts.seed`).
Sin el perfil `integrations` se levantan solo PostgreSQL, backend y frontend; el panel muestra que los servicios
externos no están disponibles.

### Desarrollo sin Docker
```bash
# Backend
cd backend
python -m venv .venv && .venv/Scripts/activate          # Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
# en .env usa localhost en DATABASE_URL, GENERATOR_URL y METRICS_URL
alembic upgrade head && python -m scripts.seed
uvicorn app.main:app --reload --port 8080

# Frontend (otra terminal)
cd frontend
npm install
npm run dev      # http://localhost:5173, reenvía /public /media /auth /admin al backend :8080
```

### Despliegue en AWS EC2
Guía completa paso a paso en **[docs/DESPLIEGUE.md](docs/DESPLIEGUE.md)**. Resumen, en una instancia Ubuntu 24.04
con los puertos 80/443 abiertos:

```bash
git clone https://github.com/jezvleeschower-cloud/blog.git && cd blog
bash deploy/setup-ec2.sh          # una vez: Docker + swap (luego salir y volver a entrar)
SEED_DEMO=true bash deploy/deploy.sh
```

`deploy.sh` genera los secretos, obtiene HTTPS automático con Caddy (dominio `<ip>.sslip.io` si no tienes
uno propio) y levanta todo con `docker-compose.prod.yml`, donde solo Caddy publica puertos.

## Credenciales de prueba y datos de ejemplo

| | Valor de ejemplo (`.env.example`) |
|---|---|
| Correo | `admin@example.com` |
| Contraseña | `Cambia-Esta-Clave-123` |

El administrador se crea con `ADMIN_EMAIL` / `ADMIN_PASSWORD` del `.env`. **Cámbialos antes de publicar el sitio.**

Contenido de ejemplo (4 etiquetas, 3 publicaciones, 2 proyectos, 3 hitos de carrera y ajustes del sitio):

```bash
# con Docker: pon SEED_DEMO=true en .env y reinicia el backend, o bien
docker compose exec backend python -m scripts.seed_demo
# sin Docker
cd backend && python -m scripts.seed_demo
```

Es idempotente: no duplica nada y no pisa ajustes que ya se hayan editado.

## Variables de entorno

| Variable | Ejemplo | Uso |
|---|---|---|
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | `blog` / — / `blog` | Base de datos (contenedor) |
| `DATABASE_URL` | `postgresql+psycopg://blog:…@postgres:5432/blog` | Conexión del backend |
| `ENVIRONMENT` | `local` | `production` activa las comprobaciones de seguridad y oculta `/docs` |
| `JWT_SECRET` | 48 caracteres aleatorios | Firma de los tokens (**obligatorio**, 32+ caracteres) |
| `ACCESS_TOKEN_MINUTES` / `REFRESH_TOKEN_DAYS` | `15` / `7` | Duración de la sesión |
| `CORS_ORIGINS` | `["http://localhost:5173"]` | Orígenes permitidos (lista explícita) |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | — | Administrador inicial (contraseña de 12+ caracteres) |
| `GENERATOR_URL` | `http://generator:8001` | static-sites-generator (desde el backend) |
| `METRICS_URL` | `http://metrics:8000` | metrics-navigation (desde el backend) |
| `METRICS_ADMIN_KEY` | — | Clave de administración del servicio de métricas (secreta) |
| `METRICS_PUBLIC_URL` | `http://localhost:8000` | Dónde envía el navegador los eventos (también entra en la CSP) |
| `METRICS_BEACON_KEY` | `pk_live_blog_…` | Clave **pública** del beacon (va en el navegador) |
| `METRICS_SITE` / `METRICS_TIMEZONE` | `blog` / `America/Mexico_City` | Sitio y zona horaria de las métricas |
| `SEED_DEMO` | `false` | `true` crea el contenido de ejemplo al arrancar |

## Comandos

| Tarea | Comando |
|---|---|
| Levantar todo | `docker compose --profile integrations up -d --build` |
| Ver logs del backend | `docker compose logs -f backend` |
| Nueva migración | `docker compose exec backend alembic revision -m "..."` |
| Pruebas backend | `cd backend && pytest -q` |
| Pruebas backend en Python 3.12 (como producción) | `docker compose run --rm --no-deps -e DATABASE_URL=sqlite:// backend python -m pytest -q` |
| Lint y formato backend | `cd backend && ruff check . && ruff format --check .` |
| Pruebas frontend | `cd frontend && npm test` |
| Tipos + build frontend | `cd frontend && npm run build` |
| Exportar OpenAPI | `curl http://localhost:8080/openapi.json -o docs/openapi.json` |

## Estructura de carpetas

```
blog/
├── backend/
│   ├── app/
│   │   ├── api/            # routers (públicos, admin, auth) y dependencias
│   │   ├── services/       # reglas de negocio
│   │   ├── repositories/   # acceso a datos (SQLAlchemy)
│   │   ├── models/         # tablas
│   │   ├── schemas/        # Pydantic (entrada/salida)
│   │   ├── integrations/   # clientes del generador y de métricas
│   │   └── core/           # config, seguridad, saneado HTML, errores, rate limit
│   ├── alembic/versions/   # migraciones 0001–0005
│   ├── scripts/            # seed (admin) y seed_demo (contenido de ejemplo)
│   └── tests/              # pytest
├── frontend/
│   ├── src/
│   │   ├── features/       # blog, projects, career, about, grep, site, admin/*
│   │   │   └── admin/      # auth, layout, metrics, posts, editor, media, settings…
│   │   ├── components/     # piezas reutilizables del sitio público
│   │   ├── lib/            # cliente API, saneado, beacon de métricas
│   │   └── test/           # Vitest
│   └── nginx/              # plantilla de nginx (proxy, CSP, caché, gzip)
├── infra/metrics/          # registro del sitio en metrics-navigation (montado en el contenedor)
├── services/               # repos del profesor (no versionados aquí)
├── docs/                   # openapi.json y capturas
└── docker-compose.yml
```

## Modelo de datos

```mermaid
erDiagram
    users ||--o{ posts : escribe
    posts }o--o{ tags : "post_tags"
    media |o--o{ posts : "portada"
    media |o--o{ projects : "imagen"

    users {
        uuid id PK
        string email UK
        string password_hash "argon2id"
        string role
        bool is_active
        int token_version "revoca sesiones"
        datetime created_at
        datetime updated_at
    }
    posts {
        uuid id PK
        string slug UK
        string title
        string excerpt
        json content "documento TipTap"
        text content_html "saneado"
        string status "draft|published|scheduled"
        datetime published_at
        int reading_minutes
        uuid cover_media_id FK
        uuid author_id FK
        datetime deleted_at "borrado lógico"
    }
    tags {
        uuid id PK
        string name UK
        string slug UK
        string color
    }
    post_tags {
        uuid post_id FK
        uuid tag_id FK
    }
    media {
        uuid id PK
        string filename
        string original_name
        string mime
        int size_bytes
        string alt_text
    }
    projects {
        uuid id PK
        string title
        text description
        json technologies
        string demo_url
        string repo_url
        uuid image_media_id FK
        int sort_order
        bool visible
    }
    career_entries {
        uuid id PK
        string type "work|education|certification|achievement"
        string organization
        string role
        date start_date
        date end_date
        text description
        bool visible
    }
    settings {
        string key PK "site|about|social|seo"
        json value
    }
    site_builds {
        uuid id PK
        string kind "post|section"
        string ref
        string engine
        string status
        string generator_page_id
        string generator_build_id
        text error
    }
```

Índices en `slug`, `status` y `published_at`; `created_at`/`updated_at` en las tablas de contenido
(`settings` guarda solo `updated_at`); borrado lógico en `posts`; nombres de archivo aleatorios en `media`.

## API

Documentación interactiva completa en **http://localhost:8080/docs** y especificación en
[`docs/openapi.json`](docs/openapi.json), que se importa directamente en Postman o Thunder Client
(*Import → OpenAPI*) como colección de pruebas manuales.

| Método | Ruta | Acceso |
|---|---|---|
| POST | `/auth/login` (límite de intentos) · `/auth/refresh` · `/auth/logout` · GET `/auth/me` | — / admin |
| GET | `/public/posts` (`q`, `tag`, `page`, `page_size`) · `/public/posts/{slug}` | público |
| GET | `/public/projects` · `/public/career` · `/public/about` · `/public/config` | público |
| GET | `/public/search?q=` — buscador `grep`: resultados por sección con fragmento y posiciones a resaltar | público |
| GET | `/media/<archivo>` | público |
| CRUD | `/admin/posts` (filtros `q`, `status`, `tag`, orden y paginación) · POST `/admin/posts/{id}/duplicate` | admin |
| CRUD | `/admin/tags` (con contador de uso) · `/admin/media` (subida multipart) | admin |
| CRUD | `/admin/projects` · POST `/admin/projects/reorder` · `/admin/career` | admin |
| GET/PUT | `/admin/settings` · `/admin/settings/{site\|about\|social\|seo}` | admin |
| PATCH/POST | `/admin/settings/profile` · `/admin/settings/password` (piden la contraseña actual) | admin |
| POST/GET | `/admin/site/builds` · `/admin/site/builds/{id}` — generación del sitio estático | admin |
| GET | `/admin/metrics/overview?from=&to=&granularity=day\|hour` · `/admin/metrics/posts/{id}` | admin |
| GET | `/admin/integrations/health` | admin |

Errores uniformes: `{"error": {"code": "...", "message": "...", "details": ...}}`. Listados paginados:
`{"items": [...], "total", "page", "page_size", "pages"}`.

## Funcionalidades

**Sitio público:** blog paginado con búsqueda y filtro por etiqueta, detalle con portada y tiempo de lectura,
proyectos, línea de tiempo de carrera con filtros, “sobre mí” y **`grep`** (buscador estilo terminal; acepta
`grep "fastapi"`, atajo de teclado `/`). Responsive, modo claro/oscuro, metaetiquetas SEO y Open Graph,
estados de carga/error/vacío y accesibilidad (enlace “saltar al contenido”, foco visible, etiquetas ARIA).

**Panel (`/panel`):**
- **Métricas** reales: visitas, sesiones, visitantes, serie por día u hora, publicaciones y páginas más vistas,
  origen del tráfico; filtros de fecha y vista de tabla. Gráficas SVG con paleta validada para daltonismo.
- **Posts:** tabla con búsqueda, filtros, orden, paginación y acciones masivas; estados borrador/publicado/programado;
  duplicar; portada; etiquetas; slug; resumen; vista previa; **autoguardado**.
- **Proyectos** (orden y visibilidad), **Carrera**, **Etiquetas** (color y contador), **Media** (subida múltiple,
  arrastrar y soltar, validación de tipo y tamaño, texto alternativo) y **Ajustes** (sitio, sobre mí, redes, SEO,
  cuenta y generación del sitio estático con su estado).
- Barra lateral contraíble, buscador rápido `Ctrl+K`, avisos, confirmación antes de borrar y menú móvil.

**Editor (TipTap):** negrita, cursiva, subrayado, tachado, H1–H4, listas con viñetas/numeradas/de tareas,
alineación, citas, código en línea y bloques con resaltado, enlaces, imágenes desde Media (o pegando/arrastrando),
tablas, color y resaltado, deshacer/rehacer, línea horizontal, contador de palabras y atajos de teclado.
Guarda el documento en JSON y el HTML saneado. Como el backend no admite `style`, alineación/color/resaltado se
guardan como **clases** de una paleta fija.

## Integraciones del profesor

**static-sites-generator.** `POST /api/v1/pages` con la instantánea del contenido publicado y consulta del estado
con `GET /api/v1/builds/{id}`. Contrato verificado con compilaciones reales: `canvas_blocks[].block_type` es un
enum (`HEADING`, `PARAGRAPH`, …) y los tipos desconocidos se descartan sin error, así que el HTML saneado viaja en
un bloque `PARAGRAPH`. Solo se compila contenido ya publicado.

**metrics-navigation.**
- *Escritura:* el frontend envía `PAGEVIEW` en cada cambio de ruta y `ENGAGEMENT` (tiempo y scroll) al salir, con
  el formato del `beacon.js` oficial, a `POST /v1/collect`. Respeta Do Not Track y Global Privacy Control.
  El sitio `blog` y su canal se registran con [`infra/metrics/bootstrap.yaml`](infra/metrics/bootstrap.yaml),
  montado en el contenedor (sin modificar el repo). Solo se aceptan eventos del origen del frontend.
- *Lectura:* consulta GraphQL `trafico` (`POST /v1/query`) con variables tipadas. **No** se usa
  `GET /api/v1/documents/{id}/metrics` porque devuelve números fijos de ejemplo.

## Seguridad

| Riesgo | Medida |
|---|---|
| XSS | HTML saneado en el servidor con lista blanca (`bleach`: sin `script`, `style`, `iframe`, `on*` ni `javascript:`) y otra vez en el navegador (DOMPurify). El texto de búsqueda se resalta sin `innerHTML`. CSP `script-src 'self'`. |
| Contraseñas | argon2id; misma respuesta y tiempo para correo inexistente (sin enumeración de usuarios). |
| Fuerza bruta | Límite de intentos en login y en cambio de correo/contraseña (429). |
| Sesiones | Access token de 15 min solo en memoria; refresh en `sessionStorage`. **Revocables:** `token_version` en cada JWT; logout y cambio de contraseña invalidan todas las sesiones. |
| Inyección | ORM con parámetros; `LIKE` escapado; GraphQL con variables, nunca concatenado; IDs de servicios externos codificados en la URL. |
| Endpoints admin | Todos detrás de `require_admin` (probado: 401 sin token). Respuestas privadas con `Cache-Control: no-store`. |
| Subidas | Validación por firma binaria (PNG/JPEG/GIF/WebP, sin SVG), 5 MB máx., nombre aleatorio, `nosniff`. |
| Enlaces | Solo `http(s)`, `mailto:` y rutas internas; `rel="noopener noreferrer"`; redirección del login solo a `/panel`. |
| Cabeceras | CSP, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `Referrer-Policy`, `Permissions-Policy`, `nosniff`. |
| CORS | Lista explícita de orígenes, nunca `*`. |
| Secretos | Solo en `.env` (ignorado por git). Con `ENVIRONMENT=production` el backend **no arranca** con secretos débiles o de ejemplo, ni con CORS a localhost, y oculta `/docs`. La clave de admin de métricas nunca llega al navegador. |

**Antes de entregar o publicar:** genera `JWT_SECRET` nuevo, cambia `POSTGRES_PASSWORD` (y `DATABASE_URL`),
`ADMIN_PASSWORD`, `METRICS_ADMIN_KEY` y `METRICS_BEACON_KEY`, y usa `ENVIRONMENT=production`.

## Pruebas

| Suite | Cantidad | Qué cubre |
|---|---|---|
| Backend (pytest) | 87 | Autenticación, revocación de sesiones, rate limit, CRUD de todo el CMS, validaciones, saneado HTML, posts programados, búsqueda `grep`, subidas, ajustes, integraciones (clientes HTTP simulados, errores, GraphQL), seed de ejemplo y configuración de producción |
| Frontend (Vitest) | 37 | Saneado XSS, `grep` y resaltado, enlaces seguros y clases del editor, renovación de sesión (incluidas peticiones simultáneas y fallos de red), beacon de métricas y Do Not Track, login (validación, errores y redirección segura) |

Las pruebas del backend no necesitan PostgreSQL (SQLite en memoria) y también se ejecutan en el contenedor con
Python 3.12, la versión de producción.

## Limitaciones conocidas
- El servicio de métricas no ofrece dispositivos ni tiempo de lectura por página en su consulta de tráfico; el
  panel no los muestra.
- El generador (motor Astro) entrega una página de vista previa con la fuente dentro de un `<pre>`, no un sitio
  final; es el comportamiento actual de ese servicio.
- El refresh token vive en `sessionStorage` porque el backend lo entrega en el cuerpo de la respuesta; una cookie
  `httpOnly` sería más robusta frente a XSS.
- La CSP permite estilos en línea (`style-src 'unsafe-inline'`) porque React los usa para valores dinámicos.
