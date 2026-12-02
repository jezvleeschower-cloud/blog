from typing import Annotated

from fastapi import APIRouter, Query

from app.api.deps import CareerSvc, PostSvc, ProjectSvc, SearchSvc, SettingsSvc
from app.core.pagination import Pagination, make_page
from app.core.config import get_settings
from app.schemas.career import CareerPublic
from app.schemas.common import Page
from app.schemas.integrations import PublicConfig
from app.schemas.post import PostPublic, PostPublicListItem
from app.schemas.project import ProjectPublic
from app.schemas.search import SearchResponse
from app.schemas.settings import PublicAbout

router = APIRouter(prefix="/public", tags=["public"])


@router.get("/posts", response_model=Page[PostPublicListItem])
def list_posts(
    service: PostSvc,
    pg: Pagination,
    q: Annotated[str | None, Query(max_length=100)] = None,
    tag: Annotated[str | None, Query(max_length=80, description="slug de etiqueta")] = None,
):
    items, total = service.list_public(pg, q, tag)
    return make_page(items, total, pg)


@router.get("/posts/{slug}", response_model=PostPublic)
def get_post(slug: str, service: PostSvc):
    return service.get_public(slug)


@router.get("/projects", response_model=list[ProjectPublic])
def list_projects(service: ProjectSvc):
    return service.list_public()


@router.get("/career", response_model=list[CareerPublic])
def list_career(service: CareerSvc):
    return service.list_public()


@router.get("/about", response_model=PublicAbout)
def about(service: SettingsSvc):
    return service.public_about()


@router.get("/search", response_model=SearchResponse)
def search(service: SearchSvc, q: Annotated[str, Query(min_length=2, max_length=100)]):
    """Buscador global estilo `grep`: coincidencias agrupadas por sección, con fragmento y
    posiciones [inicio, fin) dentro del fragmento para resaltarlas."""
    return service.search(q)


@router.get("/config", response_model=PublicConfig)
def public_config():
    """Datos públicos para el frontend: dónde enviar los eventos del beacon de métricas."""
    s = get_settings()
    return {
        "metrics_beacon_url": s.metrics_public_url,
        "metrics_beacon_key": s.metrics_beacon_key,
        "metrics_site": s.metrics_site,
    }
