import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.schemas._types import HttpUrlStr, ShortText
from app.schemas.media import MediaOut


class ProjectCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    title: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=2000)
    technologies: list[ShortText] = Field(default_factory=list, max_length=20)
    demo_url: HttpUrlStr | None = None
    repo_url: HttpUrlStr | None = None
    image_media_id: uuid.UUID | None = None
    sort_order: int | None = Field(default=None, ge=0)  # None = al final
    visible: bool = True


class ProjectUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    title: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=2000)
    technologies: list[ShortText] | None = Field(default=None, max_length=20)
    demo_url: HttpUrlStr | None = None      # null explícito = quitar
    repo_url: HttpUrlStr | None = None
    image_media_id: uuid.UUID | None = None
    sort_order: int | None = Field(default=None, ge=0)
    visible: bool | None = None


class ProjectReorder(BaseModel):
    ids: list[uuid.UUID] = Field(min_length=1, max_length=200)


class ProjectPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    title: str
    description: str
    technologies: list[str]
    demo_url: str | None
    repo_url: str | None
    image: MediaOut | None


class ProjectOut(ProjectPublic):
    sort_order: int
    visible: bool
    created_at: datetime
    updated_at: datetime
