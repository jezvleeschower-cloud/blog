from __future__ import annotations

import uuid
from datetime import UTC, datetime
from html import escape

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import AppError, ConflictError, NotFoundError, ValidationFailed
from app.integrations.static_site_generator import TERMINAL, SiteGenerator, build_payload
from app.models.site_build import SiteBuild
from app.repositories.career_repository import CareerRepository
from app.repositories.post_repository import PostRepository
from app.repositories.project_repository import ProjectRepository
from app.services.settings_service import SettingsService

SECTIONS = ("about", "projects", "career")


class SiteBuildService:
    def __init__(self, db: Session, generator: SiteGenerator):
        self.db = db
        self.generator = generator
        self.posts = PostRepository(db)

    # ---- contenido a compilar -------------------------------------------------
    def _post_payload(self, post_id: uuid.UUID) -> tuple[str, dict]:
        post = self.posts.get(post_id)
        if not post or post.deleted_at is not None:
            raise NotFoundError("Publicación no encontrada")
        # Un sitio estático es público: solo se compila lo que ya es visible.
        if not self.posts.get_public_by_slug(post.slug, datetime.now(UTC)):
            raise ConflictError("Solo se pueden compilar publicaciones ya publicadas")
        payload = build_payload(
            engine=get_settings().site_engine, template="post", title=post.title, slug=post.slug,
            html=post.content_html, description=post.excerpt,
            published_at=post.published_at.isoformat() if post.published_at else None,
        )
        return post.slug, payload

    def _section_payload(self, name: str) -> tuple[str, dict]:
        if name not in SECTIONS:
            raise ValidationFailed("Sección no válida", {"allowed": list(SECTIONS)})
        if name == "about":
            about = SettingsService(self.db).get_all().about
            skills = "".join(f"<li>{escape(s)}</li>" for s in about.skills)
            html = (f"<h2>{escape(about.display_name)}</h2><p>{escape(about.headline)}</p>"
                    f"<p>{escape(about.bio)}</p><ul>{skills}</ul>")
            title = "Acerca de"
        elif name == "projects":
            items = ProjectRepository(self.db).all_visible()
            html = "".join(
                f"<article><h3>{escape(p.title)}</h3><p>{escape(p.description)}</p>"
                f"<p>{escape(', '.join(p.technologies))}</p></article>" for p in items
            )
            title = "Proyectos"
        else:
            items = CareerRepository(self.db).all_visible()
            html = "".join(
                f"<article><h3>{escape(c.role)} · {escape(c.organization)}</h3>"
                f"<p>{c.start_date} – {c.end_date or 'actualidad'}</p><p>{escape(c.description)}</p></article>"
                for c in items
            )
            title = "Trayectoria"
        payload = build_payload(
            engine=get_settings().site_engine, template="section", title=title, slug=name, html=html,
            document_id=f"section-{name}",
        )
        return name, payload

    # ---- operaciones ------------------------------------------------------------
    def create(self, kind: str, ref: str) -> SiteBuild:
        if kind == "post":
            try:
                post_id = uuid.UUID(ref)
            except ValueError as exc:
                raise ValidationFailed("El id de la publicación no es válido") from exc
            label, payload = self._post_payload(post_id)
        else:
            label, payload = self._section_payload(ref)

        build = SiteBuild(kind=kind, ref=label, engine=payload["engine_hint"], status="PENDING")
        self.db.add(build)
        self.db.commit()
        try:
            result = self.generator.create_page(payload)
        except AppError as exc:  # el generador falló: se deja constancia y se informa al cliente
            build.status, build.error = "FAILED", exc.message
            self.db.commit()
            raise
        build.status = result.status
        build.generator_page_id = result.page_id
        build.generator_build_id = result.build_id
        self.db.commit()
        return build

    def get(self, build_id: uuid.UUID, refresh: bool = True) -> SiteBuild:
        build = self.db.get(SiteBuild, build_id)
        if not build:
            raise NotFoundError("Compilación no encontrada")
        if refresh and build.status not in TERMINAL and build.generator_build_id:
            info = self.generator.get_build(build.generator_build_id)
            build.status, build.error = info.status, info.error
            self.db.commit()
        return build

    def list(self, limit: int = 50) -> list[SiteBuild]:
        stmt = select(SiteBuild).order_by(SiteBuild.created_at.desc(), SiteBuild.id).limit(limit)
        return list(self.db.scalars(stmt))
