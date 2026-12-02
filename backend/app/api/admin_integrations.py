import uuid

from fastapi import APIRouter, Depends

from app.api.deps import DbSession, PostSvc, require_admin
from app.api.integrations_deps import Generator, Metrics
from app.schemas.integrations import (
    BuildOut,
    BuildRequest,
    IntegrationHealth,
    MetricsOut,
)
from app.services.site_build_service import SiteBuildService

router = APIRouter(prefix="/admin", tags=["admin: integrations"], dependencies=[Depends(require_admin)])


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


@router.get("/metrics/posts/{post_id}", response_model=MetricsOut)
def post_metrics(post_id: uuid.UUID, posts: PostSvc, metrics: Metrics):
    """Métricas de una publicación; su `slug` es el document_id del servicio de métricas."""
    post = posts.get(post_id)
    data = metrics.document_metrics(post.slug).as_dict()
    return {"document_id": post.slug, **data}


@router.get("/integrations/health", response_model=IntegrationHealth)
def integrations_health(generator: Generator, metrics: Metrics):
    return {"generator": generator.health(), "metrics": metrics.health()}
