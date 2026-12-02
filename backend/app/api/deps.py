import uuid
from typing import Annotated

import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.errors import ForbiddenError, UnauthorizedError
from app.core.security import decode_token
from app.db.session import get_db
from app.models.user import User
from app.repositories.user_repository import UserRepository
from app.services.auth_service import AuthService

bearer = HTTPBearer(auto_error=False)
DbSession = Annotated[Session, Depends(get_db)]


def get_auth_service(db: DbSession) -> AuthService:
    return AuthService(UserRepository(db))


def get_current_user(
    db: DbSession,
    creds: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> User:
    if creds is None:
        raise UnauthorizedError("Falta el token de acceso")
    try:
        sub_, ver = decode_token(creds.credentials, "access")
        user_id = uuid.UUID(sub_)
    except (jwt.PyJWTError, ValueError):
        raise UnauthorizedError("Token inválido o expirado") from None
    user = UserRepository(db).get_by_id(user_id)
    if not user or not user.is_active:
        raise UnauthorizedError("Usuario no disponible")
    if ver != user.token_version:
        raise UnauthorizedError("La sesión fue cerrada; inicia sesión de nuevo")
    return user


def require_admin(user: Annotated[User, Depends(get_current_user)]) -> User:
    if user.role != "admin":
        raise ForbiddenError("Se requiere rol de administrador")
    return user


CurrentAdmin = Annotated[User, Depends(require_admin)]


from app.services.media_service import MediaService  # noqa: E402
from app.services.post_service import PostService  # noqa: E402
from app.services.tag_service import TagService  # noqa: E402


def get_post_service(db: DbSession) -> PostService:
    return PostService(db)


def get_tag_service(db: DbSession) -> TagService:
    return TagService(db)


def get_media_service(db: DbSession) -> MediaService:
    return MediaService(db)


PostSvc = Annotated[PostService, Depends(get_post_service)]
TagSvc = Annotated[TagService, Depends(get_tag_service)]
MediaSvc = Annotated[MediaService, Depends(get_media_service)]


from app.services.account_service import AccountService  # noqa: E402
from app.services.career_service import CareerService  # noqa: E402
from app.services.project_service import ProjectService  # noqa: E402
from app.services.search_service import SearchService  # noqa: E402
from app.services.settings_service import SettingsService  # noqa: E402


def get_project_service(db: DbSession) -> ProjectService:
    return ProjectService(db)


def get_career_service(db: DbSession) -> CareerService:
    return CareerService(db)


def get_settings_service(db: DbSession) -> SettingsService:
    return SettingsService(db)


def get_account_service(db: DbSession) -> AccountService:
    return AccountService(db)


def get_search_service(db: DbSession) -> SearchService:
    return SearchService(db)


ProjectSvc = Annotated[ProjectService, Depends(get_project_service)]
CareerSvc = Annotated[CareerService, Depends(get_career_service)]
SettingsSvc = Annotated[SettingsService, Depends(get_settings_service)]
AccountSvc = Annotated[AccountService, Depends(get_account_service)]
SearchSvc = Annotated[SearchService, Depends(get_search_service)]
