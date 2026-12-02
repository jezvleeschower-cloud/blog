"""Crea el administrador inicial a partir de ADMIN_EMAIL / ADMIN_PASSWORD. Es idempotente.
Uso: python -m scripts.seed"""

from app.core.config import get_settings
from app.db.session import SessionLocal
from app.repositories.user_repository import UserRepository
from app.services.auth_service import AuthService


def main() -> None:
    s = get_settings()
    if len(s.admin_password) < 12:
        raise SystemExit("ADMIN_PASSWORD debe tener al menos 12 caracteres (revisa tu .env).")
    with SessionLocal() as db:
        user, created = AuthService(UserRepository(db)).ensure_admin(
            s.admin_email, s.admin_password
        )
    print(f"Admin {'creado' if created else 'ya existía'}: {user.email}")


if __name__ == "__main__":
    main()
