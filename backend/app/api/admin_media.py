import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, File, Query, Response, UploadFile

from app.api.deps import MediaSvc, require_admin
from app.core.pagination import Pagination, make_page
from app.schemas.common import Page
from app.schemas.media import MediaOut, MediaUpdate

router = APIRouter(
    prefix="/admin/media", tags=["admin: media"], dependencies=[Depends(require_admin)]
)


@router.get("", response_model=Page[MediaOut])
def list_media(
    service: MediaSvc, pg: Pagination, q: Annotated[str | None, Query(max_length=100)] = None
):
    items, total = service.list(q, pg)
    return make_page(items, total, pg)


@router.post("", response_model=MediaOut, status_code=201)
def upload_media(service: MediaSvc, file: Annotated[UploadFile, File()]):
    # `def` (no async): la lectura y la BD son síncronas y FastAPI las corre en un hilo aparte.
    return service.upload(file.filename, file.file)


@router.patch("/{media_id}", response_model=MediaOut)
def update_media(media_id: uuid.UUID, body: MediaUpdate, service: MediaSvc):
    return service.update_alt(media_id, body.alt_text)


@router.delete("/{media_id}", status_code=204)
def delete_media(media_id: uuid.UUID, service: MediaSvc):
    service.delete(media_id)
    return Response(status_code=204)
