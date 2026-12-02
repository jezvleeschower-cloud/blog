"""Cliente del servicio `metrics-navigation` (externo). El CMS solo LEE métricas;
los eventos los envía el beacon desde el navegador. La clave de admin nunca sale del backend."""
from dataclasses import asdict, dataclass
from typing import Protocol
from urllib.parse import quote

import httpx

from app.integrations.base import json_body, request

SERVICE = "El servicio de métricas"


@dataclass
class DocumentMetrics:
    views_total: int = 0
    unique_visitors: int = 0
    avg_dwell_time_sec: float = 0.0
    bounce_rate_bp: int = 0  # puntos base: 10000 = 100 %

    def as_dict(self) -> dict:
        d = asdict(self)
        d["bounce_rate_percent"] = round(self.bounce_rate_bp / 100, 2)
        return d


class MetricsProvider(Protocol):
    def document_metrics(self, document_id: str) -> DocumentMetrics: ...
    def health(self) -> bool: ...


class HttpMetrics:
    def __init__(self, base_url: str, admin_key: str = "", timeout: float = 10.0,
                 client: httpx.Client | None = None):
        headers = {"X-Admin-Key": admin_key} if admin_key else {}
        self.client = client or httpx.Client(base_url=base_url, timeout=timeout, headers=headers)

    def document_metrics(self, document_id: str) -> DocumentMetrics:
        # quote(safe="") evita que un slug raro se salga de la ruta (p. ej. "../")
        path = f"/api/v1/documents/{quote(document_id, safe='')}/metrics"
        data = json_body(request(self.client, SERVICE, "GET", path), SERVICE)
        return DocumentMetrics(
            views_total=int(data.get("views_total", 0)),
            unique_visitors=int(data.get("unique_visitors", 0)),
            avg_dwell_time_sec=float(data.get("avg_dwell_time_sec", 0.0)),
            bounce_rate_bp=int(data.get("bounce_rate_bp", 0)),
        )

    def health(self) -> bool:
        try:
            request(self.client, SERVICE, "GET", "/health")
            return True
        except Exception:  # noqa: BLE001
            return False
