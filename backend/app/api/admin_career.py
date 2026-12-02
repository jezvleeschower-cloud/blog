import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response

from app.api.deps import CareerSvc, require_admin
from app.core.pagination import Pagination, make_page
from app.schemas.career import CareerCreate, CareerOut, CareerType, CareerUpdate
from app.schemas.common import Page

router = APIRouter(
    prefix="/admin/career", tags=["admin: career"], dependencies=[Depends(require_admin)]
)


@router.get("", response_model=Page[CareerOut])
def list_career(
    service: CareerSvc,
    pg: Pagination,
    q: Annotated[str | None, Query(max_length=100)] = None,
    type: CareerType | None = None,
    visible: bool | None = None,
):
    items, total = service.list_admin(pg, q, type, visible)
    return make_page(items, total, pg)


@router.post("", response_model=CareerOut, status_code=201)
def create_entry(body: CareerCreate, service: CareerSvc):
    return service.create(body)


@router.get("/{entry_id}", response_model=CareerOut)
def get_entry(entry_id: uuid.UUID, service: CareerSvc):
    return service.get(entry_id)


@router.patch("/{entry_id}", response_model=CareerOut)
def update_entry(entry_id: uuid.UUID, body: CareerUpdate, service: CareerSvc):
    return service.update(entry_id, body)


@router.delete("/{entry_id}", status_code=204)
def delete_entry(entry_id: uuid.UUID, service: CareerSvc):
    service.delete(entry_id)
    return Response(status_code=204)
