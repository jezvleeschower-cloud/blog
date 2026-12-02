"""Hash de contraseñas (argon2id) y tokens JWT (access + refresh)."""

from datetime import UTC, datetime, timedelta
from typing import Literal

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

from app.core.config import get_settings

TokenType = Literal["access", "refresh"]
_hasher = PasswordHasher()


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return _hasher.verify(password_hash, password)
    except (VerificationError, InvalidHashError):
        return False


def create_token(subject: str, token_type: TokenType, version: int = 0) -> str:
    s = get_settings()
    delta = (
        timedelta(minutes=s.access_token_minutes)
        if token_type == "access"
        else timedelta(days=s.refresh_token_days)
    )
    now = datetime.now(UTC)
    # "ver" = users.token_version al emitirlo: si cambia (logout, cambio de contraseña),
    # todos los tokens anteriores dejan de valer aunque no hayan expirado.
    payload = {"sub": subject, "type": token_type, "ver": version, "iat": now, "exp": now + delta}
    return jwt.encode(payload, s.jwt_secret, algorithm=s.jwt_algorithm)


def decode_token(token: str, expected_type: TokenType) -> tuple[str, int]:
    """Devuelve (sub, ver). Lanza jwt.PyJWTError si es inválido, expiró o es de otro tipo."""
    s = get_settings()
    payload = jwt.decode(
        token,
        s.jwt_secret,
        algorithms=[s.jwt_algorithm],
        options={"require": ["sub", "exp", "type"]},
    )
    if payload.get("type") != expected_type:
        raise jwt.InvalidTokenError("Tipo de token incorrecto")
    ver = payload.get("ver", 0)
    if not isinstance(ver, int):
        raise jwt.InvalidTokenError("Versión de token inválida")
    return payload["sub"], ver
