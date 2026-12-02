import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response

from app.api.deps import ProjectSvc, require_admin
from app.core.pagination import Pagination, make_page
from app.schemas.common import Page
from app.schemas.project import ProjectCreate, ProjectOut, ProjectReorder, ProjectUpdate

router = APIRouter(
    prefix="/admin/projects", tags=["admin: projects"], dependencies=[Depends(require_admin)]
)


@router.get("", response_model=Page[ProjectOut])
def list_projects(
    service: ProjectSvc,
    pg: Pagination,
    q: Annotated[str | None, Query(max_length=100)] = None,
    visible: bool | None = None,
):
    items, total = service.list_admin(pg, q, visible)
    return make_page(items, total, pg)


@router.post("", response_model=ProjectOut, status_code=201)
def create_project(body: ProjectCreate, service: ProjectSvc):
    return service.create(body)


@router.post("/reorder", status_code=204)
def reorder_projects(body: ProjectReorder, service: ProjectSvc):
    """Recibe los ids en el orden deseado; el primero queda con sort_order 0."""
    service.reorder(body.ids)
    return Response(status_code=204)


@router.get("/{project_id}", response_model=ProjectOut)
def get_project(project_id: uuid.UUID, service: ProjectSvc):
    return service.get(project_id)


@router.patch("/{project_id}", response_model=ProjectOut)
def update_project(project_id: uuid.UUID, body: ProjectUpdate, service: ProjectSvc):
    return service.update(project_id, body)


@router.delete("/{project_id}", status_code=204)
def delete_project(project_id: uuid.UUID, service: ProjectSvc):
    service.delete(project_id)
    return Response(status_code=204)
