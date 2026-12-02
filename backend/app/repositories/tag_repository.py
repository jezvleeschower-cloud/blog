import uuid

from sqlalchemy import and_, delete, func, or_, select
from sqlalchemy.orm import Session

from app.core.pagination import PageParams, escape_like
from app.models.post import Post, post_tags
from app.models.tag import Tag
from app.repositories._util import commit_or_conflict


class TagRepository:
    def __init__(self, db: Session):
        self.db = db

    def get(self, tag_id: uuid.UUID) -> Tag | None:
        return self.db.get(Tag, tag_id)

    def get_many(self, ids: list[uuid.UUID]) -> list[Tag]:
        if not ids:
            return []
        return list(self.db.scalars(select(Tag).where(Tag.id.in_(ids))))

    def exists(self, name: str, slug: str, exclude_id: uuid.UUID | None = None) -> bool:
        stmt = select(Tag.id).where(or_(func.lower(Tag.name) == name.lower(), Tag.slug == slug))
        if exclude_id:
            stmt = stmt.where(Tag.id != exclude_id)
        return self.db.scalar(stmt.limit(1)) is not None

    def list_with_counts(self, q: str | None, pg: PageParams) -> tuple[list[tuple[Tag, int]], int]:
        base = select(Tag)
        if q:
            base = base.where(Tag.name.ilike(f"%{escape_like(q)}%", escape="\\"))
        total = self.db.scalar(select(func.count()).select_from(base.subquery())) or 0
        stmt = (
            select(Tag, func.count(Post.id))
            .outerjoin(post_tags, post_tags.c.tag_id == Tag.id)
            .outerjoin(Post, and_(Post.id == post_tags.c.post_id, Post.deleted_at.is_(None)))
            .group_by(Tag.id)
            .order_by(Tag.name)
            .offset(pg.offset)
            .limit(pg.page_size)
        )
        if q:
            stmt = stmt.where(Tag.name.ilike(f"%{escape_like(q)}%", escape="\\"))
        return [(t, c) for t, c in self.db.execute(stmt).all()], total

    def add(self, tag: Tag) -> Tag:
        self.db.add(tag)
        commit_or_conflict(self.db, "Ya existe una etiqueta con ese nombre")
        self.db.refresh(tag)
        return tag

    def save(self, tag: Tag) -> Tag:
        commit_or_conflict(self.db, "Ya existe una etiqueta con ese nombre")
        self.db.refresh(tag)
        return tag

    def delete(self, tag: Tag) -> None:
        # Se borran explícitamente los vínculos (SQLite no aplica ON DELETE CASCADE por defecto).
        self.db.execute(delete(post_tags).where(post_tags.c.tag_id == tag.id))
        self.db.delete(tag)
        self.db.commit()
