"""Utilidades comunes de los clientes HTTP de servicios externos."""

import httpx

from app.core.errors import IntegrationError, IntegrationUnavailable


def request(client: httpx.Client, service: str, method: str, url: str, **kw) -> httpx.Response:
    """Ejecuta la petición y traduce fallos de red/HTTP a errores de la app.

    Nunca reenvía al cliente detalles internos del servicio externo.
    """
    try:
        resp = client.request(method, url, **kw)
    except httpx.TimeoutException as exc:
        raise IntegrationUnavailable(f"{service} no respondió a tiempo") from exc
    except httpx.TransportError as exc:
        raise IntegrationUnavailable(f"No se pudo conectar con {service}") from exc
    if resp.status_code >= 400:
        raise IntegrationError(f"{service} respondió con error {resp.status_code}")
    return resp


def json_body(resp: httpx.Response, service: str) -> dict:
    try:
        data = resp.json()
    except ValueError as exc:
        raise IntegrationError(f"{service} devolvió una respuesta no válida") from exc
    if not isinstance(data, dict):
        raise IntegrationError(f"{service} devolvió una respuesta no válida")
    return data
