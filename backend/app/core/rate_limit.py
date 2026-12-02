"""Limitador de ventana deslizante en memoria (suficiente para 1 instancia).
Si se escala a varias instancias, sustituir por Redis."""

import time
from collections import defaultdict, deque
from threading import Lock

from fastapi import Request

from app.core.config import get_settings
from app.core.errors import TooManyRequestsError

_hits: dict[str, deque[float]] = defaultdict(deque)
_lock = Lock()


def reset() -> None:
    with _lock:
        _hits.clear()


def _check(bucket: str, request: Request) -> None:
    s = get_settings()
    key = f"{bucket}:{request.client.host if request.client else 'unknown'}"
    now = time.monotonic()
    with _lock:
        q = _hits[key]
        while q and now - q[0] > s.login_rate_window_seconds:
            q.popleft()
        if len(q) >= s.login_rate_limit:
            raise TooManyRequestsError("Demasiados intentos. Intenta de nuevo en un minuto.")
        q.append(now)


def login_rate_limit(request: Request) -> None:
    _check("login", request)


def account_rate_limit(request: Request) -> None:
    """Para cambio de contraseña/correo: evita adivinar la contraseña actual con un token robado."""
    _check("account", request)
