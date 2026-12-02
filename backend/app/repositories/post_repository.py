import uuid
from datetime import datetime

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.pagination import PageParams, escape_like
from app.models.post import Post
from app.models.tag import Tag
from app.repositories._util import commit_or_conflict

SORT_COLUMNS = {
    "created_at": Post.created_at,
    "updated_at": Post.updated_at,
    "published_at": Post.published_at,
    "title": Post.title,
}


class PostRepository:
    def __init__(self, db: Session):
        self.db = db

    def get(self, post_id: uuid.UUID) -> Post | None:
        return self.db.scalar(select(Post).where(Post.id == post_id, Post.deleted_at.is_(None)))

    def get_public_by_slug(self, slug: str, now: datetime) -> Post | None:
        stmt = select(Post).where(Post.slug == slug, *self._public_filters(now))
        return self.db.scalar(stmt)

    def by_slugs(self, slugs: list[str]) -> list[Post]:
        """Posts (no borrados) cuyos slugs están en la lista; para cruzar rutas de métricas."""
        if not slugs:
            return []
        stmt = select(Post).where(Post.slug.in_(slugs), Post.deleted_at.is_(None))
        return list(self.db.scalars(stmt))

    def slug_exists(self, slug: str, exclude_id: uuid.UUID | None = None) -> bool:
        """Incluye posts borrados lógicamente: su slug sigue ocupado por el índice único."""
        stmt = select(Post.id).where(Post.slug == slug)
        if exclude_id:
            stmt = stmt.where(Post.id != exclude_id)
        return self.db.scalar(stmt.limit(1)) is not None

    @staticmethod
    def _public_filters(now: datetime):
        # "scheduled" se vuelve visible solo cuando llega su fecha, sin necesidad de un worker.
        return (
            Post.deleted_at.is_(None),
            Post.status.in_(("published", "scheduled")),
            Post.published_at.is_not(None),
            Post.published_at <= now,
        )

    def search(
        self,
        pg: PageParams,
        *,
        q: str | None = None,
        status: str | None = None,
        tag_slug: str | None = None,
        sort: str = "created_at",
        order: str = "desc",
        public_now: datetime | None = None,
        body: bool = False,
    ) -> tuple[list[Post], int]:
        stmt = select(Post).where(Post.deleted_at.is_(None))
        if public_now is not None:
            stmt = stmt.where(*self._public_filters(public_now))
        if status:
            stmt = stmt.where(Post.status == status)
        if q:
            pattern = f"%{escape_like(q)}%"
            cols = [Post.title, Post.excerpt] + ([Post.content_html] if body else [])
            stmt = stmt.where(or_(*(c.ilike(pattern, escape="\\") for c in cols)))
        if tag_slug:
            stmt = stmt.where(Post.tags.any(Tag.slug == tag_slug))

        total = self.db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
        col = SORT_COLUMNS.get(sort, Post.created_at)
        stmt = stmt.order_by(col.asc() if order == "asc" else col.desc(), Post.id)
        stmt = stmt.offset(pg.offset).limit(pg.page_size)
        return list(self.db.scalars(stmt)), total

    def add(self, post: Post) -> Post:
        self.db.add(post)
        commit_or_conflict(self.db, "Ese slug ya está en uso")
        self.db.refresh(post)
        return post

    def save(self, post: Post) -> Post:
        commit_or_conflict(self.db, "Ese slug ya está en uso")
        self.db.refresh(post)
        return post
