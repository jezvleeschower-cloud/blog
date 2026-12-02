from sqlalchemy.orm import Session

from app.core.errors import ValidationFailed
from app.core.security import hash_password, verify_password
from app.models.user import User
from app.repositories.user_repository import UserRepository


class AccountService:
    def __init__(self, db: Session):
        self.users = UserRepository(db)

    @staticmethod
    def _check_current(user: User, current_password: str) -> None:
        if not verify_password(current_password, user.password_hash):
            raise ValidationFailed("La contraseña actual es incorrecta")

    def update_email(self, user: User, email: str, current_password: str) -> User:
        self._check_current(user, current_password)
        user.email = email.lower()
        return self.users.save(user)

    def change_password(self, user: User, current_password: str, new_password: str) -> None:
        self._check_current(user, current_password)
        if new_password == current_password:
            raise ValidationFailed("La nueva contraseña debe ser distinta de la actual")
        user.password_hash = hash_password(new_password)
        user.token_version += 1  # cierra las sesiones abiertas con la contraseña anterior
        self.users.save(user)
