import uuid

import jwt

from app.core.errors import UnauthorizedError
from app.core.security import create_token, decode_token, hash_password, verify_password
from app.models.user import User
from app.repositories.user_repository import UserRepository
from app.schemas.auth import TokenPair

# Hash falso para igualar el tiempo de respuesta cuando el correo no existe
# (evita enumerar usuarios por diferencia de tiempos).
_DUMMY_HASH = hash_password("dummy-password-for-timing")


class AuthService:
    def __init__(self, users: UserRepository):
        self.users = users

    @staticmethod
    def _tokens(user: User) -> TokenPair:
        sub, ver = str(user.id), user.token_version
        return TokenPair(
            access_token=create_token(sub, "access", ver),
            refresh_token=create_token(sub, "refresh", ver),
        )

    def login(self, email: str, password: str) -> TokenPair:
        user = self.users.get_by_email(email)
        ok = verify_password(password, user.password_hash if user else _DUMMY_HASH)
        if not user or not ok or not user.is_active:
            raise UnauthorizedError("Correo o contraseña incorrectos")
        return self._tokens(user)

    def refresh(self, refresh_token: str) -> TokenPair:
        try:
            sub, ver = decode_token(refresh_token, "refresh")
            user_id = uuid.UUID(sub)
        except (jwt.PyJWTError, ValueError):
            raise UnauthorizedError("Refresh token inválido o expirado") from None
        user = self.users.get_by_id(user_id)
        if not user or not user.is_active:
            raise UnauthorizedError("Usuario no disponible")
        if ver != user.token_version:
            raise UnauthorizedError("La sesión fue cerrada; inicia sesión de nuevo")
        return self._tokens(user)

    def logout(self, user: User) -> None:
        """Cierra TODAS las sesiones del usuario (revoca access y refresh tokens emitidos)."""
        user.token_version += 1
        self.users.save(user)

    def ensure_admin(self, email: str, password: str) -> tuple[User, bool]:
        """Idempotente: crea el admin solo si no existe. Devuelve (usuario, creado)."""
        existing = self.users.get_by_email(email)
        if existing:
            return existing, False
        return self.users.create(email, hash_password(password), role="admin"), True
