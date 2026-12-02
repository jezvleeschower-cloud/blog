import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, computed_field


class MediaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    filename: str = Field(exclude=True)
    original_name: str
    mime: str
    size_bytes: int
    alt_text: str
    created_at: datetime

    @computed_field  # type: ignore[prop-decorator]
    @property
    def url(self) -> str:
        return f"/media/{self.filename}"


class MediaUpdate(BaseModel):
    alt_text: str = Field(max_length=300)
