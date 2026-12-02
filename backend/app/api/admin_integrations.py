import uuid
from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query

from app.api.deps import DbSession, require_admin
from app.api.integrations_deps import Generator, Metrics
from app.schemas.integrations import (
    BuildOut,
    BuildRequest,
    IntegrationHealth,
    MetricsOverview,
    PostMetrics,
)
from app.services.metrics_service import MetricsService
from app.services.site_build_service import SiteBuildService

router = APIRouter(
    prefix="/admin", tags=["admin: integrations"], dependencies=[Depends(require_admin)]
)


def _builds(db: DbSession, generator: Generator) -> SiteBuildService:
    return SiteBuildService(db, generator)


@router.post("/site/builds", response_model=BuildOut, status_code=202)
def create_build(body: BuildRequest, db: DbSession, generator: Generator):
    """Compila una publicación (`kind=post`, ref = id) o una sección (`kind=section`,
    ref = about | projects | career) con el generador de sitios (Astro)."""
    return _builds(db, generator).create(body.kind, body.ref)


@router.get("/site/builds", response_model=list[BuildOut])
def list_builds(db: DbSession, generator: Generator):
    return _builds(db, generator).list()


@router.get("/site/builds/{build_id}", response_model=BuildOut)
def get_build(build_id: uuid.UUID, db: DbSession, generator: Generator):
    """Devuelve el estado y, si sigue en curso, lo consulta al generador."""
    return _builds(db, generator).get(build_id)


StartQ = Annotated[
    date | None, Query(alias="from", description="Fecha inicial (inclusive), YYYY-MM-DD")
]
EndQ = Annotated[date | None, Query(alias="to", description="Fecha final (inclusive), YYYY-MM-DD")]
GranQ = Annotated[Literal["day", "hour"], Query(description="hour: máximo 7 días")]


@router.get("/metrics/overview", response_model=MetricsOverview)
def metrics_overview(
    db: DbSession,
    metrics: Metrics,
    start: StartQ = None,
    end: EndQ = None,
    granularity: GranQ = "day",
):
    """Visitas, sesiones, visitantes, serie temporal, páginas y publicaciones más vistas y
    origen del tráfico. Por defecto, los últimos 30 días."""
    return MetricsService(db, metrics).overview(start, end, granularity)


@router.get("/metrics/posts/{post_id}", response_model=PostMetrics)
def post_metrics(
    post_id: uuid.UUID,
    db: DbSession,
    metrics: Metrics,
    start: StartQ = None,
    end: EndQ = None,
    granularity: GranQ = "day",
):
    """Métricas de una publicación: tráfico de su ruta pública `/blog/<slug>`."""
    return MetricsService(db, metrics).post(post_id, start, end, granularity)


@router.get("/integrations/health", response_model=IntegrationHealth)
def integrations_health(generator: Generator, metrics: Metrics):
    return {"generator": generator.health(), "metrics": metrics.health()}
