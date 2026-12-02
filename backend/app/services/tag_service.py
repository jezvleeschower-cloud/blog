from __future__ import annotations

import uuid

from sqlalchemy.orm import Session

from app.core.errors import ConflictError, NotFoundError
from app.core.pagination import PageParams
from app.core.sanitize import slugify
from app.models.tag import Tag
from app.repositories.tag_repository import TagRepository
from app.schemas.tag import TagCreate, TagUpdate, TagWithCount


class TagService:
    def __init__(self, db: Session):
        self.repo = TagRepository(db)

    def _get(self, tag_id: uuid.UUID) -> Tag:
        tag = self.repo.get(tag_id)
        if not tag:
            raise NotFoundError("Etiqueta no encontrada")
        return tag

    def list(self, q: str | None, pg: PageParams) -> tuple[list[TagWithCount], int]:
        rows, total = self.repo.list_with_counts(q, pg)
        items = [
            TagWithCount(id=t.id, name=t.name, slug=t.slug, color=t.color, posts_count=n)
            for t, n in rows
        ]
        return items, total

    def create(self, data: TagCreate) -> Tag:
        slug = slugify(data.name) or "etiqueta"
        if self.repo.exists(data.name, slug):
            raise ConflictError("Ya existe una etiqueta con ese nombre")
        return self.repo.add(Tag(name=data.name, slug=slug, color=data.color.lower()))

    def update(self, tag_id: uuid.UUID, data: TagUpdate) -> Tag:
        tag = self._get(tag_id)
        if data.name is not None and data.name != tag.name:
            slug = slugify(data.name) or "etiqueta"
            if self.repo.exists(data.name, slug, exclude_id=tag.id):
                raise ConflictError("Ya existe una etiqueta con ese nombre")
            tag.name, tag.slug = data.name, slug
        if data.color is not None:
            tag.color = data.color.lower()
        return self.repo.save(tag)

    def delete(self, tag_id: uuid.UUID) -> None:
        self.repo.delete(self._get(tag_id))
