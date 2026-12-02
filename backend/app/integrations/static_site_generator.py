"""Cliente del servicio `static-sites-generator` del profesor (externo, no se modifica).

Contrato tomado del openapi.yaml y del código real del generador, verificado con una
compilación real (2026-12-01): `canvas_blocks[].block_type` es un enum y cada tipo lee
claves concretas de `content_payload` (PARAGRAPH → `text`). `frozen_template` solo lo usa
Quarto (`theme`, `layout_structure`); Astro/Hugo lo ignoran. Estados vistos: PENDING,
GENERATING, COMPLETED, FAILED.
"""

import uuid
from dataclasses import dataclass
from typing import Protocol
from urllib.parse import quote

import httpx

from app.integrations.base import json_body, request

SERVICE = "El generador de sitios"
TERMINAL = {"COMPLETED", "FAILED"}


@dataclass
class PageResult:
    page_id: str | None
    build_id: str | None
    status: str  # PENDING | GENERATING | COMPLETED | FAILED


@dataclass
class BuildInfo:
    build_id: str
    status: str
    error: str | None = None


class SiteGenerator(Protocol):
    def create_page(self, payload: dict) -> PageResult: ...
    def get_build(self, build_id: str) -> BuildInfo: ...
    def health(self) -> bool: ...


def build_payload(
    *,
    engine: str,
    template: str,
    title: str,
    slug: str,
    html: str,
    description: str = "",
    published_at: str | None = None,
    document_id: str | None = None,
) -> dict:
    return {
        "document_id": document_id or slug,  # mismo id que usa el beacon de métricas
        "slug": slug,
        "content_type": "DEV_BLOG",
        "engine_hint": engine,
        "async_mode": True,  # se consulta el build con GET /api/v1/builds/{id}
        "frozen_template": {"name": template, "engine": engine},
        # El generador solo reconoce HEADING|PARAGRAPH|CODE|IMAGE|SECTION|QUOTE y descarta en
        # silencio cualquier otro tipo. PARAGRAPH.text se copia tal cual al .md (Markdown admite
        # HTML crudo), así que el HTML ya saneado del CMS viaja completo en un solo bloque.
        "canvas_blocks": [
            {
                "block_id": str(uuid.uuid5(uuid.NAMESPACE_URL, f"blog:{document_id or slug}:0")),
                "block_type": "PARAGRAPH",
                "order_index": 0,
                "content_payload": {"text": html},
                "style_config": None,
            }
        ],
        "metadata_values": {
            "title": title,
            "description": description,
            "published_at": published_at,
        },
    }


class HttpSiteGenerator:
    def __init__(self, base_url: str, timeout: float = 15.0, client: httpx.Client | None = None):
        self.client = client or httpx.Client(base_url=base_url, timeout=timeout)

    def create_page(self, payload: dict) -> PageResult:
        data = json_body(
            request(self.client, SERVICE, "POST", "/api/v1/pages", json=payload), SERVICE
        )
        page_id, build_id = data.get("page_id"), data.get("build_id")
        return PageResult(
            str(page_id) if page_id else None,
            str(build_id) if build_id else None,
            str(data.get("status", "PENDING")).upper(),
        )

    def get_build(self, build_id: str) -> BuildInfo:
        path = f"/api/v1/builds/{quote(build_id, safe='')}"
        data = json_body(request(self.client, SERVICE, "GET", path), SERVICE)
        err = data.get("error_message")
        return BuildInfo(
            build_id, str(data.get("status", "PENDING")).upper(), str(err) if err else None
        )

    def health(self) -> bool:
        try:
            request(self.client, SERVICE, "GET", "/health")
            return True
        except Exception:  # noqa: BLE001 - es solo una sonda
            return False
