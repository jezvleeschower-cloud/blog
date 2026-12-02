"""Datos de ejemplo para probar el sitio: etiquetas, publicaciones, proyectos, trayectoria y
ajustes. Usa los mismos servicios que la API (validación, slugs y saneado de HTML incluidos).

Es idempotente: no duplica nada si se ejecuta otra vez y no pisa ajustes que ya se editaron.
Uso (después de `python -m scripts.seed`):  python -m scripts.seed_demo
"""

from datetime import UTC, date, datetime, timedelta

from sqlalchemy import select

from app.core.config import get_settings
from app.db.session import SessionLocal
from app.models.career import CareerEntry
from app.models.post import Post
from app.models.project import Project
from app.models.tag import Tag
from app.repositories.setting_repository import SettingRepository
from app.repositories.user_repository import UserRepository
from app.schemas.career import CareerCreate
from app.schemas.post import PostCreate
from app.schemas.project import ProjectCreate
from app.schemas.settings import AboutSettings, SeoSettings, SiteSettings, SocialSettings
from app.schemas.tag import TagCreate
from app.services.career_service import CareerService
from app.services.post_service import PostService
from app.services.project_service import ProjectService
from app.services.settings_service import SettingsService
from app.services.tag_service import TagService

TAGS = [
    ("FastAPI", "#0f766e"),
    ("React", "#2563eb"),
    ("PostgreSQL", "#7c3aed"),
    ("Docker", "#0891b2"),
]

POSTS = [
    {
        "title": "Cómo estructuro una API con FastAPI",
        "excerpt": "Routers, servicios y repositorios: una arquitectura por capas fácil de probar.",
        "tags": ["FastAPI", "PostgreSQL"],
        "days_ago": 12,
        "html": """
<h2>Capas</h2>
<p>Separo la aplicación en <strong>routers</strong> (HTTP), <strong>servicios</strong> (reglas de negocio)
y <strong>repositorios</strong> (acceso a datos). Así cada capa se prueba por separado.</p>
<ul><li>Routers delgados: validan y delegan.</li><li>Servicios sin dependencias de HTTP.</li>
<li>Repositorios con SQLAlchemy 2.x.</li></ul>
<h2>Inyección de dependencias</h2>
<pre><code class="language-python">@router.get("/posts/{slug}")
def get_post(slug: str, service: PostSvc):
    return service.get_public(slug)</code></pre>
<blockquote><p>Si una función necesita saber qué es una petición HTTP, probablemente está en la capa equivocada.</p></blockquote>
""",
    },
    {
        "title": "TanStack Query en un panel de administración",
        "excerpt": "Caché, invalidación y estados de carga sin escribir un solo useEffect para pedir datos.",
        "tags": ["React"],
        "days_ago": 6,
        "html": """
<h2>Por qué</h2>
<p>El estado del servidor no es estado de la interfaz: tiene caché, caduca y se comparte entre vistas.</p>
<h3>Lista de comprobación</h3>
<ul data-type="taskList"><li data-checked="true"><p>Claves de consulta estables</p></li>
<li data-checked="true"><p>Invalidar tras cada mutación</p></li><li data-checked="false"><p>Prefetch al pasar el ratón</p></li></ul>
<table><tbody><tr><th><p>Opción</p></th><th><p>Uso</p></th></tr>
<tr><td><p>staleTime</p></td><td><p>Evitar peticiones repetidas</p></td></tr>
<tr><td><p>placeholderData</p></td><td><p>Paginar sin parpadeos</p></td></tr></tbody></table>
""",
    },
    {
        "title": "Levantar todo el proyecto con docker compose",
        "excerpt": "PostgreSQL, backend, frontend y servicios externos con un solo comando.",
        "tags": ["Docker", "PostgreSQL"],
        "days_ago": 2,
        "html": """
<h2>Un comando</h2>
<pre><code class="language-bash">docker compose --profile integrations up -d --build</code></pre>
<p class="text-center"><mark class="hl-yellow">Nunca</mark> subas el archivo <code>.env</code> al repositorio.</p>
<ol><li>Copia <code>.env.example</code> a <code>.env</code>.</li><li>Cambia las claves.</li><li>Levanta los servicios.</li></ol>
""",
    },
]

PROJECTS = [
    {
        "title": "Blog profesional con CMS propio",
        "description": "Blog con panel de administración, editor WYSIWYG, métricas reales y generación de sitio estático.",
        "technologies": ["FastAPI", "PostgreSQL", "React", "TipTap", "Docker"],
        "repo_url": "https://github.com/",
    },
    {
        "title": "Gestor de tareas en equipo",
        "description": "Tablero kanban con permisos por proyecto y notificaciones.",
        "technologies": ["Django", "PostgreSQL", "HTMX"],
    },
]

CAREER = [
    {
        "type": "education",
        "organization": "Universidad (ejemplo)",
        "role": "Ingeniería en Software",
        "start_date": date(2022, 9, 1),
        "description": "Formación en desarrollo web, bases de datos e ingeniería de software.",
    },
    {
        "type": "work",
        "organization": "Empresa de ejemplo",
        "role": "Desarrollador backend (prácticas)",
        "start_date": date(2025, 6, 1),
        "end_date": date(2025, 12, 15),
        "description": "APIs REST con FastAPI y pruebas automatizadas.",
    },
    {
        "type": "certification",
        "organization": "Plataforma de cursos",
        "role": "Certificación en Docker",
        "start_date": date(2025, 3, 1),
        "end_date": date(2025, 3, 1),
        "description": "Contenedores, imágenes y compose.",
    },
]


def main() -> None:
    s = get_settings()
    created: list[str] = []
    with SessionLocal() as db:
        admin = UserRepository(db).get_by_email(s.admin_email)
        if not admin:
            raise SystemExit("Primero crea el administrador: python -m scripts.seed")

        tags = {t.name: t for t in db.scalars(select(Tag))}
        for name, color in TAGS:
            if name not in tags:
                tags[name] = TagService(db).create(TagCreate(name=name, color=color))
                created.append(f"etiqueta {name}")

        posts = PostService(db)
        existing = set(db.scalars(select(Post.title)))
        for p in POSTS:
            if p["title"] in existing:
                continue
            posts.create(
                PostCreate(
                    title=p["title"],
                    excerpt=p["excerpt"],
                    content={},
                    content_html=p["html"].strip(),
                    tag_ids=[tags[n].id for n in p["tags"]],
                    status="published",
                    published_at=datetime.now(UTC) - timedelta(days=p["days_ago"]),
                ),
                admin.id,
            )
            created.append(f"post «{p['title']}»")

        projects = ProjectService(db)
        existing = set(db.scalars(select(Project.title)))
        for p in PROJECTS:
            if p["title"] not in existing:
                projects.create(ProjectCreate(**p))
                created.append(f"proyecto «{p['title']}»")

        career = CareerService(db)
        existing = set(db.scalars(select(CareerEntry.role)))
        for c in CAREER:
            if c["role"] not in existing:
                career.create(CareerCreate(**c))
                created.append(f"hito «{c['role']}»")

        # Ajustes: solo las secciones que nunca se han guardado.
        repo, settings = SettingRepository(db), SettingsService(db)
        defaults = {
            "site": SiteSettings(
                title="Mi blog de desarrollo",
                tagline="Notas de un desarrollador de software",
                description="Proyectos, trayectoria y aprendizajes.",
            ),
            "about": AboutSettings(
                display_name="Nombre de ejemplo",
                headline="Desarrollador full-stack · Python y React",
                bio="Texto de ejemplo. Edítalo en Panel → Ajustes → Sobre mí.",
                skills=["Python", "FastAPI", "React", "PostgreSQL", "Docker"],
                location="México",
            ),
            "social": SocialSettings(github="https://github.com/"),
            "seo": SeoSettings(
                default_title="Mi blog de desarrollo",
                default_description="Blog profesional de un desarrollador de software.",
            ),
        }
        for key, value in defaults.items():
            if not repo.get(key):
                settings.update(key, value)
                created.append(f"ajustes «{key}»")

    print(
        "Datos de ejemplo creados:\n  - " + "\n  - ".join(created)
        if created
        else "Los datos de ejemplo ya existían; no se cambió nada."
    )


if __name__ == "__main__":
    main()
