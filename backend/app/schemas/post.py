import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.media import MediaOut
from app.schemas.tag import TagOut

PostStatus = Literal["draft", "published", "scheduled"]
SLUG_PATTERN = r"^[a-z0-9]+(?:-[a-z0-9]+)*$"


class PostCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    title: str = Field(min_length=1, max_length=200)
    slug: str | None = Field(default=None, max_length=200, pattern=SLUG_PATTERN)
    excerpt: str = Field(default="", max_length=500)
    content: dict[str, Any] = Field(default_factory=lambda: {"type": "doc", "content": []})
    content_html: str = Field(default="", max_length=500_000)
    cover_media_id: uuid.UUID | None = None
    tag_ids: list[uuid.UUID] = Field(default_factory=list, max_length=20)
    status: PostStatus = "draft"
    published_at: datetime | None = None


class PostUpdate(BaseModel):
    """Actualización parcial: solo se aplican los campos enviados."""

    model_config = ConfigDict(str_strip_whitespace=True)
    title: str | None = Field(default=None, min_length=1, max_length=200)
    slug: str | None = Field(default=None, max_length=200, pattern=SLUG_PATTERN)
    excerpt: str | None = Field(default=None, max_length=500)
    content: dict[str, Any] | None = None
    content_html: str | None = Field(default=None, max_length=500_000)
    cover_media_id: uuid.UUID | None = None  # enviar null explícito quita la portada
    tag_ids: list[uuid.UUID] | None = Field(default=None, max_length=20)
    status: PostStatus | None = None
    published_at: datetime | None = None


class PostListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    slug: str
    title: str
    excerpt: str
    status: str
    published_at: datetime | None
    reading_minutes: int
    created_at: datetime
    updated_at: datetime
    cover: MediaOut | None
    tags: list[TagOut]


class PostOut(PostListItem):
    content: dict[str, Any]
    content_html: str


# ---- Público (visitantes): sin id interno, sin estado ni JSON del editor ----
class PostPublicListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    slug: str
    title: str
    excerpt: str
    published_at: datetime | None
    reading_minutes: int
    cover: MediaOut | None
    tags: list[TagOut]


class PostPublic(PostPublicListItem):
    content_html: str
