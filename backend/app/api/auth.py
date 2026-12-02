from typing import Annotated

from fastapi import APIRouter, Depends

from app.api.deps import CurrentAdmin, get_auth_service
from app.core.rate_limit import login_rate_limit
from app.schemas.auth import LoginRequest, RefreshRequest, TokenPair, UserOut
from app.services.auth_service import AuthService

router = APIRouter(prefix="/auth", tags=["auth"])
Service = Annotated[AuthService, Depends(get_auth_service)]


@router.post("/login", response_model=TokenPair, dependencies=[Depends(login_rate_limit)])
def login(body: LoginRequest, service: Service):
    return service.login(body.email, body.password)


@router.post("/refresh", response_model=TokenPair)
def refresh(body: RefreshRequest, service: Service):
    return service.refresh(body.refresh_token)


@router.post("/logout", status_code=204)
def logout(user: CurrentAdmin, service: Service):
    """Revoca todos los tokens del usuario (en todos los dispositivos)."""
    service.logout(user)


@router.get("/me", response_model=UserOut)
def me(user: CurrentAdmin):
    return user
