# Documentación de la API — Blog CMS

API REST del blog profesional (FastAPI + PostgreSQL). Gestiona publicaciones, etiquetas, media, proyectos,
carrera y ajustes; expone el contenido público; se integra con `static-sites-generator` (sitio estático) y
`metrics-navigation` (métricas de navegación).

| | |
|---|---|
| URL base (producción) | `https://184-193-179-194.sslip.io` (rutas `/public`, `/auth`, `/admin`, `/media`) |
| URL base (local) | `http://localhost:8080` |
| Documentación interactiva | `http://localhost:8080/docs` (Swagger) y `/redoc` — solo en desarrollo |
| Especificación OpenAPI 3 | [`openapi.json`](openapi.json) — se importa en Postman / Thunder Client / Insomnia |
| Formato | JSON (UTF-8); fechas ISO 8601 en UTC; IDs UUID |

## Autenticación

JWT con dos tokens:

| Token | Duración | Uso |
|---|---|---|
| `access_token` | 15 min | Cabecera `Authorization: Bearer <access_token>` en las rutas `/admin/*` y `/auth/me` |
| `refresh_token` | 7 días | Se envía a `POST /auth/refresh` para obtener un par nuevo |

Flujo:

```bash
# 1. Iniciar sesión (máx. 5 intentos por minuto por IP → 429)
curl -X POST $API/auth/login -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"..."}'
# → {"access_token":"eyJ...","refresh_token":"eyJ...","token_type":"bearer"}

# 2. Usar el access token
curl $API/admin/posts -H "Authorization: Bearer eyJ..."

# 3. Cuando caduque (401), renovar
curl -X POST $API/auth/refresh -H "Content-Type: application/json" -d '{"refresh_token":"eyJ..."}'

# 4. Cerrar sesión: revoca TODOS los tokens emitidos (en todos los dispositivos)
curl -X POST $API/auth/logout -H "Authorization: Bearer eyJ..."
```

Cambiar la contraseña (`POST /admin/settings/password`) también revoca todas las sesiones. Un access token no
sirve como refresh token ni al revés.

## Errores

Todas las respuestas de error tienen el mismo formato:

```json
{ "error": { "code": "validation_error", "message": "Datos inválidos", "details": [ ... ] } }
```

| HTTP | `code` | Cuándo |
|---|---|---|
| 400 | `bad_request` | Petición incorrecta |
| 401 | `unauthorized` | Falta el token, es inválido, expiró o la sesión fue cerrada |
| 403 | `forbidden` | El usuario no es administrador |
| 404 | `not_found` | El recurso no existe (o fue borrado) |
| 409 | `conflict` | Slug o nombre duplicado; compilar un post no publicado |
| 413 | `payload_too_large` | Archivo de más de 5 MB |
| 415 | `unsupported_media_type` | Archivo que no es PNG, JPEG, GIF o WebP |
| 422 | `validation_error` | Datos inválidos; `details` indica el campo (`loc`) y el motivo (`msg`) |
| 429 | `too_many_requests` | Demasiados intentos de login o de cambio de correo/contraseña |
| 502 / 503 | `integration_error` / `integration_unavailable` | El generador o el servicio de métricas fallaron o no responden |
| 500 | `internal_error` | Error inesperado (sin detalles internos) |

## Paginación, filtros y orden

Los listados devuelven:

```json
{ "items": [ ... ], "total": 42, "page": 1, "page_size": 20, "pages": 3 }
```

- `page` (desde 1) y `page_size` (1–100, por defecto 20).
- `q`: búsqueda de texto (sin distinguir mayúsculas).
- `/admin/posts`: `status` (`draft|published|scheduled`), `tag` (slug), `sort` (`created_at|updated_at|published_at|title`) y `order` (`asc|desc`).

## Reglas de negocio importantes

- **Slugs**: si no se envían se generan del título; son únicos (incluidos los de posts borrados).
- **Estados**: un post `scheduled` aparece en lo público solo cuando llega su `published_at`. `published` sin fecha usa la hora actual.
- **Borrado** de posts lógico (`deleted_at`); el resto es definitivo.
- **HTML**: `content_html` se sanea con lista blanca al guardar (sin `script`, `style`, `iframe`, `on*`, `javascript:`). Alineación, color y resaltado se expresan con clases (`text-center`, `tc-red`, `hl-yellow`).
- **Media**: se valida la firma binaria del archivo (PNG, JPEG, GIF, WebP; no SVG), máx. 5 MB; se guarda con nombre aleatorio y se sirve en `/media/<archivo>`.
- **Métricas**: se leen del servicio `metrics-navigation` por GraphQL (`trafico`). Fechas inclusivas interpretadas en `America/Mexico_City`; detalle por hora solo en rangos de hasta 7 días.
- **Sitio estático**: `POST /admin/site/builds` con `{"kind":"post","ref":"<id>"}` o `{"kind":"section","ref":"about|projects|career"}`; el estado (`PENDING → GENERATING → COMPLETED|FAILED`) se consulta con `GET /admin/site/builds/{id}`.

## Ejemplos

Crear y publicar un post:

```bash
curl -X POST $API/admin/posts -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{
  "title": "Mi primer post",
  "excerpt": "Resumen corto",
  "content_html": "<h2>Hola</h2><p>Texto con <strong>negrita</strong>.</p>",
  "tag_ids": [],
  "status": "published"
}'
```

Subir una imagen:

```bash
curl -X POST $API/admin/media -H "Authorization: Bearer $TOKEN" -F "file=@foto.png"
```

Buscador `grep`:

```bash
curl "$API/public/search?q=fastapi"
# → {"query":"fastapi","total":2,"sections":{"posts":[{"title":"...","field":"content",
#     "snippet":"...FastAPI...","matches":[[12,19]]}],"projects":[...],"career":[]}}
```

Métricas de los últimos 7 días por hora:

```bash
curl "$API/admin/metrics/overview?from=2026-11-26&to=2026-12-02&granularity=hour" -H "Authorization: Bearer $TOKEN"
```

---

# Referencia de endpoints

> Generada automáticamente desde `docs/openapi.json` con `scripts/gen_api_docs.py`.

## Autenticación

### `POST /auth/login`

Login · *público*

**Cuerpo** (`application/json`): LoginRequest

**Respuestas:** `200` → TokenPair, `422` → HTTPValidationError

### `POST /auth/refresh`

Refresh · *público*

**Cuerpo** (`application/json`): RefreshRequest

**Respuestas:** `200` → TokenPair, `422` → HTTPValidationError

### `POST /auth/logout`

Logout · *🔒 admin*

Revoca todos los tokens del usuario (en todos los dispositivos).

**Respuestas:** `204`

### `GET /auth/me`

Me · *🔒 admin*

**Respuestas:** `200` → UserOut

## Público (sin autenticación)

### `GET /public/posts`

List Posts · *público*

| Parámetro | En | Tipo | Requerido | Notas |
|---|---|---|---|---|
| `q` | query | string \| null | no |  |
| `tag` | query | string \| null | no | slug de etiqueta |
| `page` | query | integer | no | ≥ 1, por defecto `1` |
| `page_size` | query | integer | no | ≥ 1, ≤ 100, por defecto `20` |

**Respuestas:** `200` → Page_PostPublicListItem_, `422` → HTTPValidationError

### `GET /public/posts/{slug}`

Get Post · *público*

| Parámetro | En | Tipo | Requerido | Notas |
|---|---|---|---|---|
| `slug` | path | string | sí |  |

**Respuestas:** `200` → PostPublic, `422` → HTTPValidationError

### `GET /public/projects`

List Projects · *público*

**Respuestas:** `200` → ProjectPublic[]

### `GET /public/career`

List Career · *público*

**Respuestas:** `200` → CareerPublic[]

### `GET /public/about`

About · *público*

**Respuestas:** `200` → PublicAbout

### `GET /public/search`

Search · *público*

Buscador global estilo `grep`: coincidencias agrupadas por sección, con fragmento y
posiciones [inicio, fin) dentro del fragmento para resaltarlas.

| Parámetro | En | Tipo | Requerido | Notas |
|---|---|---|---|---|
| `q` | query | string | sí | mín 2, máx 100 |

**Respuestas:** `200` → SearchResponse, `422` → HTTPValidationError

### `GET /public/config`

Public Config · *público*

Datos públicos para el frontend: dónde enviar los eventos del beacon de métricas.

**Respuestas:** `200` → PublicConfig

## Admin · Publicaciones

### `GET /admin/posts`

List Posts · *🔒 admin*

| Parámetro | En | Tipo | Requerido | Notas |
|---|---|---|---|---|
| `q` | query | string \| null | no |  |
| `status` | query | `draft` \| `published` \| `scheduled` \| null | no |  |
| `tag` | query | string \| null | no | slug de etiqueta |
| `sort` | query | `created_at` \| `updated_at` \| `published_at` \| `title` | no | por defecto `"created_at"` |
| `order` | query | `asc` \| `desc` | no | por defecto `"desc"` |
| `page` | query | integer | no | ≥ 1, por defecto `1` |
| `page_size` | query | integer | no | ≥ 1, ≤ 100, por defecto `20` |

**Respuestas:** `200` → Page_PostListItem_, `422` → HTTPValidationError

### `POST /admin/posts`

Create Post · *🔒 admin*

**Cuerpo** (`application/json`): PostCreate

**Respuestas:** `201` → PostOut, `422` → HTTPValidationError

### `GET /admin/posts/{post_id}`

Get Post · *🔒 admin*

| Parámetro | En | Tipo | Requerido | Notas |
|---|---|---|---|---|
| `post_id` | path | string (uuid) | sí |  |

**Respuestas:** `200` → PostOut, `422` → HTTPValidationError

### `PATCH /admin/posts/{post_id}`

Update Post · *🔒 admin*

| Parámetro | En | Tipo | Requerido | Notas |
|---|---|---|---|---|
| `post_id` | path | string (uuid) | sí |  |

**Cuerpo** (`application/json`): PostUpdate

**Respuestas:** `200` → PostOut, `422` → HTTPValidationError

### `DELETE /admin/posts/{post_id}`

Delete Post · *🔒 admin*

| Parámetro | En | Tipo | Requerido | Notas |
|---|---|---|---|---|
| `post_id` | path | string (uuid) | sí |  |

**Respuestas:** `204`, `422` → HTTPValidationError

### `POST /admin/posts/{post_id}/duplicate`

Duplicate Post · *🔒 admin*

| Parámetro | En | Tipo | Requerido | Notas |
|---|---|---|---|---|
| `post_id` | path | string (uuid) | sí |  |

**Respuestas:** `201` → PostOut, `422` → HTTPValidationError

## Admin · Etiquetas

### `GET /admin/tags`

List Tags · *🔒 admin*

| Parámetro | En | Tipo | Requerido | Notas |
|---|---|---|---|---|
| `q` | query | string \| null | no |  |
| `page` | query | integer | no | ≥ 1, por defecto `1` |
| `page_size` | query | integer | no | ≥ 1, ≤ 100, por defecto `20` |

**Respuestas:** `200` → Page_TagWithCount_, `422` → HTTPValidationError

### `POST /admin/tags`

Create Tag · *🔒 admin*

**Cuerpo** (`application/json`): TagCreate

**Respuestas:** `201` → TagOut, `422` → HTTPValidationError

### `PATCH /admin/tags/{tag_id}`

Update Tag · *🔒 admin*

| Parámetro | En | Tipo | Requerido | Notas |
|---|---|---|---|---|
| `tag_id` | path | string (uuid) | sí |  |

**Cuerpo** (`application/json`): TagUpdate

**Respuestas:** `200` → TagOut, `422` → HTTPValidationError

### `DELETE /admin/tags/{tag_id}`

Delete Tag · *🔒 admin*

| Parámetro | En | Tipo | Requerido | Notas |
|---|---|---|---|---|
| `tag_id` | path | string (uuid) | sí |  |

**Respuestas:** `204`, `422` → HTTPValidationError

## Admin · Media

### `GET /admin/media`

List Media · *🔒 admin*

| Parámetro | En | Tipo | Requerido | Notas |
|---|---|---|---|---|
| `q` | query | string \| null | no |  |
| `page` | query | integer | no | ≥ 1, por defecto `1` |
| `page_size` | query | integer | no | ≥ 1, ≤ 100, por defecto `20` |

**Respuestas:** `200` → Page_MediaOut_, `422` → HTTPValidationError

### `POST /admin/media`

Upload Media · *🔒 admin*

**Cuerpo** (`multipart/form-data`): Body_upload_media_admin_media_post

**Respuestas:** `201` → MediaOut, `422` → HTTPValidationError

### `PATCH /admin/media/{media_id}`

Update Media · *🔒 admin*

| Parámetro | En | Tipo | Requerido | Notas |
|---|---|---|---|---|
| `media_id` | path | string (uuid) | sí |  |

**Cuerpo** (`application/json`): MediaUpdate

**Respuestas:** `200` → MediaOut, `422` → HTTPValidationError

### `DELETE /admin/media/{media_id}`

Delete Media · *🔒 admin*

| Parámetro | En | Tipo | Requerido | Notas |
|---|---|---|---|---|
| `media_id` | path | string (uuid) | sí |  |

**Respuestas:** `204`, `422` → HTTPValidationError

## Admin · Proyectos

### `GET /admin/projects`

List Projects · *🔒 admin*

| Parámetro | En | Tipo | Requerido | Notas |
|---|---|---|---|---|
| `q` | query | string \| null | no |  |
| `visible` | query | boolean \| null | no |  |
| `page` | query | integer | no | ≥ 1, por defecto `1` |
| `page_size` | query | integer | no | ≥ 1, ≤ 100, por defecto `20` |

**Respuestas:** `200` → Page_ProjectOut_, `422` → HTTPValidationError

### `POST /admin/projects`

Create Project · *🔒 admin*

**Cuerpo** (`application/json`): ProjectCreate

**Respuestas:** `201` → ProjectOut, `422` → HTTPValidationError

### `POST /admin/projects/reorder`

Reorder Projects · *🔒 admin*

Recibe los ids en el orden deseado; el primero queda con sort_order 0.

**Cuerpo** (`application/json`): ProjectReorder

**Respuestas:** `204`, `422` → HTTPValidationError

### `GET /admin/projects/{project_id}`

Get Project · *🔒 admin*

| Parámetro | En | Tipo | Requerido | Notas |
|---|---|---|---|---|
| `project_id` | path | string (uuid) | sí |  |

**Respuestas:** `200` → ProjectOut, `422` → HTTPValidationError

### `PATCH /admin/projects/{project_id}`

Update Project · *🔒 admin*

| Parámetro | En | Tipo | Requerido | Notas |
|---|---|---|---|---|
| `project_id` | path | string (uuid) | sí |  |

**Cuerpo** (`application/json`): ProjectUpdate

**Respuestas:** `200` → ProjectOut, `422` → HTTPValidationError

### `DELETE /admin/projects/{project_id}`

Delete Project · *🔒 admin*

| Parámetro | En | Tipo | Requerido | Notas |
|---|---|---|---|---|
| `project_id` | path | string (uuid) | sí |  |

**Respuestas:** `204`, `422` → HTTPValidationError

## Admin · Carrera

### `GET /admin/career`

List Career · *🔒 admin*

| Parámetro | En | Tipo | Requerido | Notas |
|---|---|---|---|---|
| `q` | query | string \| null | no |  |
| `type` | query | `work` \| `education` \| `certification` \| `achievement` \| null | no |  |
| `visible` | query | boolean \| null | no |  |
| `page` | query | integer | no | ≥ 1, por defecto `1` |
| `page_size` | query | integer | no | ≥ 1, ≤ 100, por defecto `20` |

**Respuestas:** `200` → Page_CareerOut_, `422` → HTTPValidationError

### `POST /admin/career`

Create Entry · *🔒 admin*

**Cuerpo** (`application/json`): CareerCreate

**Respuestas:** `201` → CareerOut, `422` → HTTPValidationError

### `GET /admin/career/{entry_id}`

Get Entry · *🔒 admin*

| Parámetro | En | Tipo | Requerido | Notas |
|---|---|---|---|---|
| `entry_id` | path | string (uuid) | sí |  |

**Respuestas:** `200` → CareerOut, `422` → HTTPValidationError

### `PATCH /admin/career/{entry_id}`

Update Entry · *🔒 admin*

| Parámetro | En | Tipo | Requerido | Notas |
|---|---|---|---|---|
| `entry_id` | path | string (uuid) | sí |  |

**Cuerpo** (`application/json`): CareerUpdate

**Respuestas:** `200` → CareerOut, `422` → HTTPValidationError

### `DELETE /admin/career/{entry_id}`

Delete Entry · *🔒 admin*

| Parámetro | En | Tipo | Requerido | Notas |
|---|---|---|---|---|
| `entry_id` | path | string (uuid) | sí |  |

**Respuestas:** `204`, `422` → HTTPValidationError

## Admin · Ajustes y cuenta

### `GET /admin/settings`

Get Settings All · *🔒 admin*

**Respuestas:** `200` → AllSettings

### `PUT /admin/settings/site`

Put Site · *🔒 admin*

**Cuerpo** (`application/json`): SiteSettings

**Respuestas:** `200` → SiteSettings, `422` → HTTPValidationError

### `PUT /admin/settings/about`

Put About · *🔒 admin*

**Cuerpo** (`application/json`): AboutSettings

**Respuestas:** `200` → AboutSettings, `422` → HTTPValidationError

### `PUT /admin/settings/social`

Put Social · *🔒 admin*

**Cuerpo** (`application/json`): SocialSettings

**Respuestas:** `200` → SocialSettings, `422` → HTTPValidationError

### `PUT /admin/settings/seo`

Put Seo · *🔒 admin*

**Cuerpo** (`application/json`): SeoSettings

**Respuestas:** `200` → SeoSettings, `422` → HTTPValidationError

### `PATCH /admin/settings/profile`

Update Profile · *🔒 admin*

**Cuerpo** (`application/json`): ProfileUpdate

**Respuestas:** `200` → UserOut, `422` → HTTPValidationError

### `POST /admin/settings/password`

Change Password · *🔒 admin*

**Cuerpo** (`application/json`): PasswordChange

**Respuestas:** `204`, `422` → HTTPValidationError

## Admin · Generador de sitios y métricas

### `GET /admin/site/builds`

List Builds · *🔒 admin*

**Respuestas:** `200` → BuildOut[]

### `POST /admin/site/builds`

Create Build · *🔒 admin*

Compila una publicación (`kind=post`, ref = id) o una sección (`kind=section`,
ref = about | projects | career) con el generador de sitios (Astro).

**Cuerpo** (`application/json`): BuildRequest

**Respuestas:** `202` → BuildOut, `422` → HTTPValidationError

### `GET /admin/site/builds/{build_id}`

Get Build · *🔒 admin*

Devuelve el estado y, si sigue en curso, lo consulta al generador.

| Parámetro | En | Tipo | Requerido | Notas |
|---|---|---|---|---|
| `build_id` | path | string (uuid) | sí |  |

**Respuestas:** `200` → BuildOut, `422` → HTTPValidationError

### `GET /admin/metrics/overview`

Metrics Overview · *🔒 admin*

Visitas, sesiones, visitantes, serie temporal, páginas y publicaciones más vistas y
origen del tráfico. Por defecto, los últimos 30 días.

| Parámetro | En | Tipo | Requerido | Notas |
|---|---|---|---|---|
| `from` | query | string (date) \| null | no | Fecha inicial (inclusive), YYYY-MM-DD |
| `to` | query | string (date) \| null | no | Fecha final (inclusive), YYYY-MM-DD |
| `granularity` | query | `day` \| `hour` | no | hour: máximo 7 días por defecto `"day"` |

**Respuestas:** `200` → MetricsOverview, `422` → HTTPValidationError

### `GET /admin/metrics/posts/{post_id}`

Post Metrics · *🔒 admin*

Métricas de una publicación: tráfico de su ruta pública `/blog/<slug>`.

| Parámetro | En | Tipo | Requerido | Notas |
|---|---|---|---|---|
| `post_id` | path | string (uuid) | sí |  |
| `from` | query | string (date) \| null | no | Fecha inicial (inclusive), YYYY-MM-DD |
| `to` | query | string (date) \| null | no | Fecha final (inclusive), YYYY-MM-DD |
| `granularity` | query | `day` \| `hour` | no | hour: máximo 7 días por defecto `"day"` |

**Respuestas:** `200` → PostMetrics, `422` → HTTPValidationError

### `GET /admin/integrations/health`

Integrations Health · *🔒 admin*

**Respuestas:** `200` → IntegrationHealth

## Sistema

### `GET /health`

Health · *público*

**Respuestas:** `200`

## Esquemas

**`AboutPublic`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `display_name` | string | no | máx 100, por defecto `""` |
| `headline` | string | no | máx 200, por defecto `""` |
| `bio` | string | no | máx 5000, por defecto `""` |
| `skills` | string[] | no | máx elementos 50 |
| `contact_email` | string (email) \| null | no |  |
| `location` | string | no | máx 100, por defecto `""` |
| `photo` | MediaOut \| null | no |  |

**`AboutSettings`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `display_name` | string | no | máx 100, por defecto `""` |
| `headline` | string | no | máx 200, por defecto `""` |
| `bio` | string | no | máx 5000, por defecto `""` |
| `skills` | string[] | no | máx elementos 50 |
| `contact_email` | string (email) \| null | no |  |
| `location` | string | no | máx 100, por defecto `""` |
| `photo_media_id` | string (uuid) \| null | no |  |

**`AllSettings`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `site` | SiteSettings | sí |  |
| `about` | AboutSettings | sí |  |
| `social` | SocialSettings | sí |  |
| `seo` | SeoSettings | sí |  |

**`Body_upload_media_admin_media_post`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `file` | string | sí |  |

**`BuildOut`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `id` | string (uuid) | sí |  |
| `kind` | string | sí |  |
| `ref` | string | sí |  |
| `engine` | string | sí |  |
| `status` | string | sí |  |
| `generator_page_id` | string \| null | sí |  |
| `generator_build_id` | string \| null | sí |  |
| `error` | string \| null | sí |  |
| `created_at` | string (date-time) | sí |  |
| `updated_at` | string (date-time) | sí |  |

**`BuildRequest`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `kind` | `post` \| `section` | sí |  |
| `ref` | string | sí | mín 1, máx 100 |

**`CareerCreate`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `type` | `work` \| `education` \| `certification` \| `achievement` | sí |  |
| `organization` | string | sí | mín 1, máx 120 |
| `role` | string | sí | mín 1, máx 120 |
| `start_date` | string (date) | sí |  |
| `end_date` | string (date) \| null | no |  |
| `description` | string | no | máx 3000, por defecto `""` |
| `visible` | boolean | no | por defecto `true` |

**`CareerOut`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `id` | string (uuid) | sí |  |
| `type` | string | sí |  |
| `organization` | string | sí |  |
| `role` | string | sí |  |
| `start_date` | string (date) | sí |  |
| `end_date` | string (date) \| null | sí |  |
| `description` | string | sí |  |
| `visible` | boolean | sí |  |

**`CareerPublic`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `id` | string (uuid) | sí |  |
| `type` | string | sí |  |
| `organization` | string | sí |  |
| `role` | string | sí |  |
| `start_date` | string (date) | sí |  |
| `end_date` | string (date) \| null | sí |  |
| `description` | string | sí |  |

**`CareerUpdate`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `type` | `work` \| `education` \| `certification` \| `achievement` \| null | no |  |
| `organization` | string \| null | no |  |
| `role` | string \| null | no |  |
| `start_date` | string (date) \| null | no |  |
| `end_date` | string (date) \| null | no |  |
| `description` | string \| null | no |  |
| `visible` | boolean \| null | no |  |

**`HTTPValidationError`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `detail` | ValidationError[] | no |  |

**`IntegrationHealth`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `generator` | boolean | sí |  |
| `metrics` | boolean | sí |  |

**`LoginRequest`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `email` | string (email) | sí |  |
| `password` | string | sí | mín 1, máx 128 |

**`MediaOut`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `id` | string (uuid) | sí |  |
| `original_name` | string | sí |  |
| `mime` | string | sí |  |
| `size_bytes` | integer | sí |  |
| `alt_text` | string | sí |  |
| `created_at` | string (date-time) | sí |  |
| `url` | string | sí | (solo lectura) |

**`MediaUpdate`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `alt_text` | string | sí | máx 300 |

**`MetricsOverview`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `range` | MetricsRange | sí |  |
| `totals` | MetricsTotals | sí |  |
| `series` | MetricsPoint[] | sí |  |
| `top_pages` | MetricsRow[] | sí |  |
| `top_posts` | TopPost[] | sí |  |
| `referrers` | MetricsRow[] | sí |  |
| `completeness` | string | sí |  |
| `data_until` | string (date-time) \| null | sí |  |

**`MetricsPoint`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `bucket` | string (date-time) | sí |  |
| `pageviews` | integer | sí |  |
| `sessions` | integer | sí |  |

**`MetricsRange`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `start` | string (date) | sí |  |
| `end` | string (date) | sí |  |
| `granularity` | `day` \| `hour` | sí |  |

**`MetricsRow`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `key` | string | sí |  |
| `views` | integer | sí |  |

**`MetricsTotals`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `pageviews` | integer | sí |  |
| `sessions` | integer | sí |  |
| `unique_visitors` | integer | sí |  |

**`Page_CareerOut_`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `items` | CareerOut[] | sí |  |
| `total` | integer | sí |  |
| `page` | integer | sí |  |
| `page_size` | integer | sí |  |
| `pages` | integer | sí |  |

**`Page_MediaOut_`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `items` | MediaOut[] | sí |  |
| `total` | integer | sí |  |
| `page` | integer | sí |  |
| `page_size` | integer | sí |  |
| `pages` | integer | sí |  |

**`Page_PostListItem_`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `items` | PostListItem[] | sí |  |
| `total` | integer | sí |  |
| `page` | integer | sí |  |
| `page_size` | integer | sí |  |
| `pages` | integer | sí |  |

**`Page_PostPublicListItem_`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `items` | PostPublicListItem[] | sí |  |
| `total` | integer | sí |  |
| `page` | integer | sí |  |
| `page_size` | integer | sí |  |
| `pages` | integer | sí |  |

**`Page_ProjectOut_`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `items` | ProjectOut[] | sí |  |
| `total` | integer | sí |  |
| `page` | integer | sí |  |
| `page_size` | integer | sí |  |
| `pages` | integer | sí |  |

**`Page_TagWithCount_`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `items` | TagWithCount[] | sí |  |
| `total` | integer | sí |  |
| `page` | integer | sí |  |
| `page_size` | integer | sí |  |
| `pages` | integer | sí |  |

**`PasswordChange`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `current_password` | string | sí | mín 1, máx 128 |
| `new_password` | string | sí | mín 12, máx 128 |

**`PostCreate`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `title` | string | sí | mín 1, máx 200 |
| `slug` | string \| null | no |  |
| `excerpt` | string | no | máx 500, por defecto `""` |
| `content` | object | no |  |
| `content_html` | string | no | máx 500000, por defecto `""` |
| `cover_media_id` | string (uuid) \| null | no |  |
| `tag_ids` | string (uuid)[] | no | máx elementos 20 |
| `status` | `draft` \| `published` \| `scheduled` | no | por defecto `"draft"` |
| `published_at` | string (date-time) \| null | no |  |

**`PostListItem`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `id` | string (uuid) | sí |  |
| `slug` | string | sí |  |
| `title` | string | sí |  |
| `excerpt` | string | sí |  |
| `status` | string | sí |  |
| `published_at` | string (date-time) \| null | sí |  |
| `reading_minutes` | integer | sí |  |
| `created_at` | string (date-time) | sí |  |
| `updated_at` | string (date-time) | sí |  |
| `cover` | MediaOut \| null | sí |  |
| `tags` | TagOut[] | sí |  |

**`PostMetrics`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `post_id` | string (uuid) | sí |  |
| `slug` | string | sí |  |
| `path` | string | sí |  |
| `range` | MetricsRange | sí |  |
| `totals` | MetricsTotals | sí |  |
| `series` | MetricsPoint[] | sí |  |
| `referrers` | MetricsRow[] | sí |  |
| `completeness` | string | sí |  |
| `data_until` | string (date-time) \| null | sí |  |

**`PostOut`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `id` | string (uuid) | sí |  |
| `slug` | string | sí |  |
| `title` | string | sí |  |
| `excerpt` | string | sí |  |
| `status` | string | sí |  |
| `published_at` | string (date-time) \| null | sí |  |
| `reading_minutes` | integer | sí |  |
| `created_at` | string (date-time) | sí |  |
| `updated_at` | string (date-time) | sí |  |
| `cover` | MediaOut \| null | sí |  |
| `tags` | TagOut[] | sí |  |
| `content` | object | sí |  |
| `content_html` | string | sí |  |

**`PostPublic`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `slug` | string | sí |  |
| `title` | string | sí |  |
| `excerpt` | string | sí |  |
| `published_at` | string (date-time) \| null | sí |  |
| `reading_minutes` | integer | sí |  |
| `cover` | MediaOut \| null | sí |  |
| `tags` | TagOut[] | sí |  |
| `content_html` | string | sí |  |

**`PostPublicListItem`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `slug` | string | sí |  |
| `title` | string | sí |  |
| `excerpt` | string | sí |  |
| `published_at` | string (date-time) \| null | sí |  |
| `reading_minutes` | integer | sí |  |
| `cover` | MediaOut \| null | sí |  |
| `tags` | TagOut[] | sí |  |

**`PostUpdate`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `title` | string \| null | no |  |
| `slug` | string \| null | no |  |
| `excerpt` | string \| null | no |  |
| `content` | object \| null | no |  |
| `content_html` | string \| null | no |  |
| `cover_media_id` | string (uuid) \| null | no |  |
| `tag_ids` | string (uuid)[] \| null | no |  |
| `status` | `draft` \| `published` \| `scheduled` \| null | no |  |
| `published_at` | string (date-time) \| null | no |  |

**`ProfileUpdate`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `email` | string (email) | sí |  |
| `current_password` | string | sí | mín 1, máx 128 |

**`ProjectCreate`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `title` | string | sí | mín 1, máx 120 |
| `description` | string | no | máx 2000, por defecto `""` |
| `technologies` | string[] | no | máx elementos 20 |
| `demo_url` | string \| null | no |  |
| `repo_url` | string \| null | no |  |
| `image_media_id` | string (uuid) \| null | no |  |
| `sort_order` | integer \| null | no |  |
| `visible` | boolean | no | por defecto `true` |

**`ProjectOut`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `id` | string (uuid) | sí |  |
| `title` | string | sí |  |
| `description` | string | sí |  |
| `technologies` | string[] | sí |  |
| `demo_url` | string \| null | sí |  |
| `repo_url` | string \| null | sí |  |
| `image` | MediaOut \| null | sí |  |
| `sort_order` | integer | sí |  |
| `visible` | boolean | sí |  |
| `created_at` | string (date-time) | sí |  |
| `updated_at` | string (date-time) | sí |  |

**`ProjectPublic`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `id` | string (uuid) | sí |  |
| `title` | string | sí |  |
| `description` | string | sí |  |
| `technologies` | string[] | sí |  |
| `demo_url` | string \| null | sí |  |
| `repo_url` | string \| null | sí |  |
| `image` | MediaOut \| null | sí |  |

**`ProjectReorder`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `ids` | string (uuid)[] | sí | máx elementos 200 |

**`ProjectUpdate`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `title` | string \| null | no |  |
| `description` | string \| null | no |  |
| `technologies` | string[] \| null | no |  |
| `demo_url` | string \| null | no |  |
| `repo_url` | string \| null | no |  |
| `image_media_id` | string (uuid) \| null | no |  |
| `sort_order` | integer \| null | no |  |
| `visible` | boolean \| null | no |  |

**`PublicAbout`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `site` | SiteSettings | sí |  |
| `about` | AboutPublic | sí |  |
| `social` | SocialSettings | sí |  |
| `seo` | SeoPublic | sí |  |

**`PublicConfig`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `metrics_beacon_url` | string | sí |  |
| `metrics_beacon_key` | string | sí |  |
| `metrics_site` | string | sí |  |

**`RefreshRequest`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `refresh_token` | string | sí |  |

**`SearchHit`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `kind` | `post` \| `project` \| `career` | sí |  |
| `ref` | string | sí |  |
| `title` | string | sí |  |
| `field` | string | sí |  |
| `snippet` | string | sí |  |
| `matches` | integer[][] | sí |  |

**`SearchResponse`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `query` | string | sí |  |
| `total` | integer | sí |  |
| `sections` | SearchSections | sí |  |

**`SearchSections`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `posts` | SearchHit[] | sí |  |
| `projects` | SearchHit[] | sí |  |
| `career` | SearchHit[] | sí |  |

**`SeoPublic`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `default_title` | string | no | máx 70, por defecto `""` |
| `default_description` | string | no | máx 160, por defecto `""` |
| `indexable` | boolean | no | por defecto `true` |
| `og_image` | MediaOut \| null | no |  |

**`SeoSettings`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `default_title` | string | no | máx 70, por defecto `""` |
| `default_description` | string | no | máx 160, por defecto `""` |
| `indexable` | boolean | no | por defecto `true` |
| `og_image_media_id` | string (uuid) \| null | no |  |

**`SiteSettings`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `title` | string | no | mín 1, máx 100, por defecto `"Mi blog"` |
| `tagline` | string | no | máx 200, por defecto `""` |
| `description` | string | no | máx 300, por defecto `""` |

**`SocialSettings`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `github` | string \| null | no |  |
| `linkedin` | string \| null | no |  |
| `x` | string \| null | no |  |
| `instagram` | string \| null | no |  |
| `youtube` | string \| null | no |  |
| `website` | string \| null | no |  |

**`TagCreate`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `name` | string | sí | mín 1, máx 60 |
| `color` | string | no | patrón `^#[0-9a-fA-F]{6}$`, por defecto `"#6366f1"` |

**`TagOut`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `id` | string (uuid) | sí |  |
| `name` | string | sí |  |
| `slug` | string | sí |  |
| `color` | string | sí |  |

**`TagUpdate`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `name` | string \| null | no |  |
| `color` | string \| null | no |  |

**`TagWithCount`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `id` | string (uuid) | sí |  |
| `name` | string | sí |  |
| `slug` | string | sí |  |
| `color` | string | sí |  |
| `posts_count` | integer | no | por defecto `0` |

**`TokenPair`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `access_token` | string | sí |  |
| `refresh_token` | string | sí |  |
| `token_type` | string | no | por defecto `"bearer"` |

**`TopPost`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `post_id` | string (uuid) | sí |  |
| `slug` | string | sí |  |
| `title` | string | sí |  |
| `views` | integer | sí |  |

**`UserOut`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `id` | string (uuid) | sí |  |
| `email` | string (email) | sí |  |
| `role` | string | sí |  |

**`ValidationError`**

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `loc` | string \| integer[] | sí |  |
| `msg` | string | sí |  |
| `type` | string | sí |  |
| `input` | object | no |  |
| `ctx` | object | no |  |

