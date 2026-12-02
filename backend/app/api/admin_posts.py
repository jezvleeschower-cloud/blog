import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, Response

from app.api.deps import CurrentAdmin, PostSvc, require_admin
from app.core.pagination import Pagination, make_page
from app.schemas.common import Page
from app.schemas.post import PostCreate, PostListItem, PostOut, PostStatus, PostUpdate

router = APIRouter(
    prefix="/admin/posts", tags=["admin: posts"], dependencies=[Depends(require_admin)]
)


@router.get("", response_model=Page[PostListItem])
def list_posts(
    service: PostSvc,
    pg: Pagination,
    q: Annotated[str | None, Query(max_length=100)] = None,
    status: PostStatus | None = None,
    tag: Annotated[str | None, Query(max_length=80, description="slug de etiqueta")] = None,
    sort: Literal["created_at", "updated_at", "published_at", "title"] = "created_at",
    order: Literal["asc", "desc"] = "desc",
):
    items, total = service.list_admin(pg, q=q, status=status, tag_slug=tag, sort=sort, order=order)
    return make_page(items, total, pg)


@router.post("", response_model=PostOut, status_code=201)
def create_post(body: PostCreate, service: PostSvc, user: CurrentAdmin):
    return service.create(body, user.id)


@router.get("/{post_id}", response_model=PostOut)
def get_post(post_id: uuid.UUID, service: PostSvc):
    return service.get(post_id)


@router.patch("/{post_id}", response_model=PostOut)
def update_post(post_id: uuid.UUID, body: PostUpdate, service: PostSvc):
    return service.update(post_id, body)


@router.post("/{post_id}/duplicate", response_model=PostOut, status_code=201)
def duplicate_post(post_id: uuid.UUID, service: PostSvc, user: CurrentAdmin):
    return service.duplicate(post_id, user.id)


@router.delete("/{post_id}", status_code=204)
def delete_post(post_id: uuid.UUID, service: PostSvc):
    service.delete(post_id)
    return Response(status_code=204)
