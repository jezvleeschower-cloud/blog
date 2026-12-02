import uuid
from datetime import date, datetime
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


class MetricsRange(BaseModel):
    start: date
    end: date
    granularity: Literal["day", "hour"]


class MetricsTotals(BaseModel):
    pageviews: int
    sessions: int
    unique_visitors: int


class MetricsPoint(BaseModel):
    bucket: datetime
    pageviews: int
    sessions: int


class MetricsRow(BaseModel):
    key: str
    views: int


class TopPost(BaseModel):
    post_id: uuid.UUID
    slug: str
    title: str
    views: int


class MetricsOverview(BaseModel):
    """Panel general. Fuente: consulta GraphQL `trafico` del servicio de métricas."""

    range: MetricsRange
    totals: MetricsTotals
    series: list[MetricsPoint]
    top_pages: list[MetricsRow]
    top_posts: list[TopPost]
    referrers: list[MetricsRow]
    completeness: str  # COMPLETA | PARCIAL | OBSOLETA | ESTIMADA
    data_until: datetime | None


class PostMetrics(BaseModel):
    post_id: uuid.UUID
    slug: str
    path: str
    range: MetricsRange
    totals: MetricsTotals
    series: list[MetricsPoint]
    referrers: list[MetricsRow]
    completeness: str
    data_until: datetime | None


class IntegrationHealth(BaseModel):
    generator: bool
    metrics: bool


class PublicConfig(BaseModel):
    """Lo que el frontend público necesita saber (sin secretos)."""

    metrics_beacon_url: str
    metrics_beacon_key: str  # clave pública del canal beacon; vacía = beacon desactivado
    metrics_site: str
