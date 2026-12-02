"""Cliente del servicio `metrics-navigation` (externo, no se modifica).

El CMS solo LEE métricas; los eventos los envía el beacon desde el navegador.
Se usa la consulta GraphQL `trafico` (POST /v1/query), que calcula sobre los eventos reales.
El REST `GET /api/v1/documents/{id}/metrics` NO se usa: devuelve números fijos de ejemplo.
La clave de admin nunca sale del backend.
"""

from dataclasses import dataclass, field
from datetime import datetime
from typing import Literal, Protocol

import httpx

from app.core.errors import IntegrationError, ValidationFailed
from app.integrations.base import json_body, request

SERVICE = "El servicio de métricas"
Granularity = Literal["day", "hour"]

TRAFFIC_QUERY = """
query Trafico(
  $sitio: String!, $desde: DateTime!, $hasta: DateTime!, $grano: Grano!, $ruta: String
) {
  trafico(sitioSlug: $sitio, desde: $desde, hasta: $hasta, grano: $grano, ruta: $ruta) {
    pageviews
    sesiones
    visitantesUnicosEstimados
    porRuta { clave valor }
    porReferrer { clave valor }
    serie { cubo pageviews sesiones }
    procedencia { completitud datosHasta }
  }
}
"""


@dataclass
class Point:
    bucket: datetime
    pageviews: int
    sessions: int


@dataclass
class Traffic:
    pageviews: int = 0
    sessions: int = 0
    unique_visitors: int = 0
    by_path: list[tuple[str, int]] = field(default_factory=list)
    by_referrer: list[tuple[str, int]] = field(default_factory=list)
    series: list[Point] = field(default_factory=list)
    completeness: str = "PARCIAL"
    data_until: datetime | None = None


class MetricsProvider(Protocol):
    def traffic(
        self,
        site: str,
        start: datetime,
        end: datetime,
        granularity: Granularity,
        path: str | None = None,
    ) -> Traffic: ...
    def health(self) -> bool: ...


def _parse_dt(value: str | None) -> datetime | None:
    return datetime.fromisoformat(value) if value else None


def parse_traffic(data: dict) -> Traffic:
    t = data.get("trafico") or {}
    prov = t.get("procedencia") or {}
    return Traffic(
        pageviews=int(t.get("pageviews", 0)),
        sessions=int(t.get("sesiones", 0)),
        unique_visitors=int(t.get("visitantesUnicosEstimados", 0)),
        by_path=[(str(r["clave"]), int(r["valor"])) for r in t.get("porRuta") or []],
        by_referrer=[(str(r["clave"]), int(r["valor"])) for r in t.get("porReferrer") or []],
        series=[
            Point(datetime.fromisoformat(p["cubo"]), int(p["pageviews"]), int(p["sesiones"]))
            for p in t.get("serie") or []
        ],
        completeness=str(prov.get("completitud") or "PARCIAL"),
        data_until=_parse_dt(prov.get("datosHasta")),
    )


class HttpMetrics:
    def __init__(
        self,
        base_url: str,
        admin_key: str = "",
        timeout: float = 10.0,
        client: httpx.Client | None = None,
    ):
        headers = {"X-Admin-Key": admin_key} if admin_key else {}
        self.client = client or httpx.Client(base_url=base_url, timeout=timeout, headers=headers)

    def _graphql(self, query: str, variables: dict) -> dict:
        resp = request(
            self.client, SERVICE, "POST", "/v1/query", json={"query": query, "variables": variables}
        )
        body = json_body(resp, SERVICE)
        errors = body.get("errors")
        if errors:
            # Los errores de GraphQL llegan con HTTP 200: se traducen sin exponer detalles internos.
            code = ((errors[0] or {}).get("extensions") or {}).get("code")
            if code == "RANGO_INVALIDO":
                raise ValidationFailed(str(errors[0].get("message", "Rango de fechas no válido")))
            if code == "SITIO_NO_ENCONTRADO":
                raise IntegrationError(f"{SERVICE} no tiene registrado el sitio del blog")
            raise IntegrationError(f"{SERVICE} no pudo responder la consulta")
        data = body.get("data")
        if not isinstance(data, dict):
            raise IntegrationError(f"{SERVICE} devolvió una respuesta no válida")
        return data

    def traffic(
        self,
        site: str,
        start: datetime,
        end: datetime,
        granularity: Granularity,
        path: str | None = None,
    ) -> Traffic:
        data = self._graphql(
            TRAFFIC_QUERY,
            {
                "sitio": site,
                "desde": start.isoformat(),
                "hasta": end.isoformat(),
                "grano": "HORA" if granularity == "hour" else "DIA",
                "ruta": path,
            },
        )
        try:
            return parse_traffic(data)
        except (KeyError, TypeError, ValueError) as exc:
            raise IntegrationError(f"{SERVICE} devolvió una respuesta no válida") from exc

    def health(self) -> bool:
        try:
            request(self.client, SERVICE, "GET", "/health")
            return True
        except Exception:  # noqa: BLE001 - es solo una sonda
            return False
