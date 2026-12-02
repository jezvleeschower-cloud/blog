import uuid
from datetime import UTC, datetime

from sqlalchemy.orm import Session

from app.core.errors import ConflictError, NotFoundError, ValidationFailed
from app.core.pagination import PageParams
from app.core.sanitize import reading_minutes, sanitize_html, slugify, unique_slug
from app.models.media import Media
from app.models.post import Post
from app.models.tag import Tag
from app.repositories.media_repository import MediaRepository
from app.repositories.post_repository import PostRepository
from app.repositories.tag_repository import TagRepository
from app.schemas.post import PostCreate, PostUpdate


def _utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt.astimezone(UTC)


class PostService:
    def __init__(self, db: Session):
        self.posts = PostRepository(db)
        self.tags = TagRepository(db)
        self.media = MediaRepository(db)

    # ---------- helpers ----------
    def _get(self, post_id: uuid.UUID) -> Post:
        post = self.posts.get(post_id)
        if not post:
            raise NotFoundError("Post no encontrado")
        return post

    def _resolve_tags(self, ids: list[uuid.UUID]) -> list[Tag]:
        wanted = set(ids)
        found = self.tags.get_many(list(wanted))
        if len(found) != len(wanted):
            raise ValidationFailed("Una o más etiquetas no existen")
        return found

    def _resolve_cover(self, media_id: uuid.UUID | None) -> Media | None:
        if media_id is None:
            return None
        media = self.media.get(media_id)
        if not media:
            raise ValidationFailed("La imagen de portada no existe")
        return media

    @staticmethod
    def _apply_status(post: Post, status: str, published_at: datetime | None) -> None:
        now = datetime.now(UTC)
        pa = _utc(published_at) if published_at else None
        if status == "scheduled":
            if pa is None or pa <= now:
                raise ValidationFailed("Un post programado necesita una fecha futura")
            post.published_at = pa
        elif status == "published":
            if pa is not None and pa > now:
                status = "scheduled"  # fecha futura = programado
                post.published_at = pa
            else:
                post.published_at = pa or (_utc(post.published_at) if post.published_at else now)
        post.status = status

    # ---------- admin ----------
    def create(self, data: PostCreate, author_id: uuid.UUID) -> Post:
        if data.slug:
            if self.posts.slug_exists(data.slug):
                raise ConflictError("Ese slug ya está en uso")
            slug = data.slug
        else:
            slug = unique_slug(slugify(data.title, 190), self.posts.slug_exists)

        html = sanitize_html(data.content_html)
        post = Post(
            slug=slug,
            title=data.title,
            excerpt=data.excerpt,
            content=data.content,
            content_html=html,
            reading_minutes=reading_minutes(html),
            author_id=author_id,
            status="draft",
        )
        post.cover = self._resolve_cover(data.cover_media_id)
        post.tags = self._resolve_tags(data.tag_ids)
        self._apply_status(post, data.status, data.published_at)
        return self.posts.add(post)

    def update(self, post_id: uuid.UUID, data: PostUpdate) -> Post:
        post = self._get(post_id)
        fields = data.model_dump(exclude_unset=True)

        if fields.get("title") is not None:
            post.title = fields["title"]
        if fields.get("slug") is not None and fields["slug"] != post.slug:
            if self.posts.slug_exists(fields["slug"], exclude_id=post.id):
                raise ConflictError("Ese slug ya está en uso")
            post.slug = fields["slug"]
        if fields.get("excerpt") is not None:
            post.excerpt = fields["excerpt"]
        if fields.get("content") is not None:
            post.content = fields["content"]
        if fields.get("content_html") is not None:
            post.content_html = sanitize_html(fields["content_html"])
            post.reading_minutes = reading_minutes(post.content_html)
        if "cover_media_id" in fields:
            post.cover = self._resolve_cover(fields["cover_media_id"])
        if fields.get("tag_ids") is not None:
            post.tags = self._resolve_tags(fields["tag_ids"])
        if fields.get("status") is not None or fields.get("published_at") is not None:
            self._apply_status(post, fields.get("status") or post.status, fields.get("published_at"))
        return self.posts.save(post)

    def duplicate(self, post_id: uuid.UUID, author_id: uuid.UUID) -> Post:
        src = self._get(post_id)
        title = f"{src.title[:190]} (copia)"
        copy = Post(
            slug=unique_slug(slugify(title, 190), self.posts.slug_exists),
            title=title,
            excerpt=src.excerpt,
            content=src.content,
            content_html=src.content_html,
            reading_minutes=src.reading_minutes,
            author_id=author_id,
            status="draft",
        )
        copy.cover = src.cover
        copy.tags = list(src.tags)
        return self.posts.add(copy)

    def delete(self, post_id: uuid.UUID) -> None:
        post = self._get(post_id)
        post.deleted_at = datetime.now(UTC)  # borrado lógico
        self.posts.save(post)

    def get(self, post_id: uuid.UUID) -> Post:
        return self._get(post_id)

    def list_admin(self, pg: PageParams, **filters) -> tuple[list[Post], int]:
        return self.posts.search(pg, **filters)

    # ---------- público ----------
    def list_public(self, pg: PageParams, q: str | None, tag_slug: str | None):
        return self.posts.search(
            pg, q=q, tag_slug=tag_slug, sort="published_at", order="desc",
            public_now=datetime.now(UTC),
        )

    def get_public(self, slug: str) -> Post:
        post = self.posts.get_public_by_slug(slug, datetime.now(UTC))
        if not post:
            raise NotFoundError("Publicación no encontrada")
        return post
