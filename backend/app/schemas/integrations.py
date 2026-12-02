import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Section = Literal["about", "projects", "career"]


class BuildRequest(BaseModel):
    kind: Literal["post", "section"]
    # post → id de la publicación; section → about | projects | career
    ref: str = Field(min_length=1, max_length=100)


class BuildOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    kind: str
    ref: str
    engine: str
    status: str
    generator_page_id: str | None
    generator_build_id: str | None
    error: str | None
    created_at: datetime
    updated_at: datetime


class MetricsOut(BaseModel):
    document_id: str
    views_total: int
    unique_visitors: int
    avg_dwell_time_sec: float
    bounce_rate_bp: int
    bounce_rate_percent: float


class IntegrationHealth(BaseModel):
    generator: bool
    metrics: bool


class PublicConfig(BaseModel):
    """Lo que el frontend público necesita saber (sin secretos)."""
    metrics_beacon_url: str
    metrics_beacon_key: str  # clave pública del canal beacon; vacía = beacon desactivado
    metrics_site: str
