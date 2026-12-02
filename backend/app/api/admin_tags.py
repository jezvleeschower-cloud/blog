import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response

from app.api.deps import TagSvc, require_admin
from app.core.pagination import Pagination, make_page
from app.schemas.common import Page
from app.schemas.tag import TagCreate, TagOut, TagUpdate, TagWithCount

router = APIRouter(
    prefix="/admin/tags", tags=["admin: tags"], dependencies=[Depends(require_admin)]
)


@router.get("", response_model=Page[TagWithCount])
def list_tags(
    service: TagSvc, pg: Pagination, q: Annotated[str | None, Query(max_length=60)] = None
):
    items, total = service.list(q, pg)
    return make_page(items, total, pg)


@router.post("", response_model=TagOut, status_code=201)
def create_tag(body: TagCreate, service: TagSvc):
    return service.create(body)


@router.patch("/{tag_id}", response_model=TagOut)
def update_tag(tag_id: uuid.UUID, body: TagUpdate, service: TagSvc):
    return service.update(tag_id, body)


@router.delete("/{tag_id}", status_code=204)
def delete_tag(tag_id: uuid.UUID, service: TagSvc):
    service.delete(tag_id)
    return Response(status_code=204)
