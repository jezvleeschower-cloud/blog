from __future__ import annotations

import uuid
from pathlib import Path
from typing import BinaryIO

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import (
    ConflictError,
    NotFoundError,
    PayloadTooLargeError,
    UnsupportedMediaError,
    ValidationFailed,
)
from app.core.pagination import PageParams
from app.models.media import Media
from app.repositories.media_repository import MediaRepository


def detect_image(data: bytes) -> tuple[str, str] | None:
    """Detecta el tipo REAL por su firma binaria (no se confía en extensión ni Content-Type).
    SVG queda fuera a propósito: puede contener scripts."""
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png", ".png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg", ".jpg"
    if data.startswith((b"GIF87a", b"GIF89a")):
        return "image/gif", ".gif"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp", ".webp"
    return None


def _upload_dir() -> Path:
    path = Path(get_settings().upload_dir)
    path.mkdir(parents=True, exist_ok=True)
    return path


class MediaService:
    def __init__(self, db: Session):
        self.repo = MediaRepository(db)

    def _get(self, media_id: uuid.UUID) -> Media:
        media = self.repo.get(media_id)
        if not media:
            raise NotFoundError("Archivo no encontrado")
        return media

    def list(self, q: str | None, pg: PageParams) -> tuple[list[Media], int]:
        return self.repo.list(q, pg)

    def upload(self, original_name: str | None, stream: BinaryIO) -> Media:
        limit = get_settings().max_upload_bytes
        data = stream.read(limit + 1)
        if not data:
            raise ValidationFailed("El archivo está vacío")
        if len(data) > limit:
            raise PayloadTooLargeError(f"El archivo supera el máximo de {limit // (1024 * 1024)} MB")
        detected = detect_image(data)
        if detected is None:
            raise UnsupportedMediaError("Solo se permiten imágenes PNG, JPEG, GIF o WebP")
        mime, ext = detected

        filename = f"{uuid.uuid4().hex}{ext}"
        path = _upload_dir() / filename
        path.write_bytes(data)
        name = Path(original_name or "").name.strip()[:255] or "imagen"
        try:
            return self.repo.add(
                Media(filename=filename, original_name=name, mime=mime, size_bytes=len(data))
            )
        except Exception:
            path.unlink(missing_ok=True)
            raise

    def update_alt(self, media_id: uuid.UUID, alt_text: str) -> Media:
        media = self._get(media_id)
        media.alt_text = alt_text.strip()
        return self.repo.save(media)

    def delete(self, media_id: uuid.UUID) -> None:
        media = self._get(media_id)
        if self.repo.in_use(media.id):
            raise ConflictError("El archivo está en uso (portada, proyecto o ajustes)")
        filename = media.filename
        self.repo.delete(media)
        (_upload_dir() / filename).unlink(missing_ok=True)
