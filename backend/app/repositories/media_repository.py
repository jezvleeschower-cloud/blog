from __future__ import annotations

import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.pagination import PageParams, escape_like
from app.models.media import Media
from app.models.post import Post
from app.models.project import Project
from app.models.setting import Setting
from app.repositories._util import commit_or_conflict


class MediaRepository:
    def __init__(self, db: Session):
        self.db = db

    def get(self, media_id: uuid.UUID) -> Media | None:
        return self.db.get(Media, media_id)

    def list(self, q: str | None, pg: PageParams) -> tuple[list[Media], int]:
        stmt = select(Media)
        if q:
            stmt = stmt.where(Media.original_name.ilike(f"%{escape_like(q)}%", escape="\\"))
        total = self.db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
        stmt = (
            stmt.order_by(Media.created_at.desc(), Media.id).offset(pg.offset).limit(pg.page_size)
        )
        return list(self.db.scalars(stmt)), total

    def in_use(self, media_id: uuid.UUID) -> bool:
        """¿Se usa como portada de un post, imagen de un proyecto o en los ajustes?"""
        if self.db.scalar(
            select(Post.id)
            .where(Post.cover_media_id == media_id, Post.deleted_at.is_(None))
            .limit(1)
        ):
            return True
        if self.db.scalar(select(Project.id).where(Project.image_media_id == media_id).limit(1)):
            return True
        target = str(media_id)
        for key in ("about", "seo"):
            row = self.db.get(Setting, key)
            if row and target in (str(v) for v in row.value.values()):
                return True
        return False

    def add(self, media: Media) -> Media:
        self.db.add(media)
        commit_or_conflict(self.db, "No se pudo guardar el archivo")
        self.db.refresh(media)
        return media

    def save(self, media: Media) -> Media:
        self.db.commit()
        self.db.refresh(media)
        return media

    def delete(self, media: Media) -> None:
        self.db.delete(media)
        self.db.commit()
