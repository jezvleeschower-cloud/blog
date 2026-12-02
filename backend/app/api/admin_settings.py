from fastapi import APIRouter, Depends, Response

from app.api.deps import AccountSvc, CurrentAdmin, SettingsSvc, require_admin
from app.core.rate_limit import account_rate_limit
from app.schemas.auth import UserOut
from app.schemas.settings import (
    AboutSettings,
    AllSettings,
    PasswordChange,
    ProfileUpdate,
    SeoSettings,
    SiteSettings,
    SocialSettings,
)

router = APIRouter(
    prefix="/admin/settings", tags=["admin: settings"], dependencies=[Depends(require_admin)]
)


@router.get("", response_model=AllSettings)
def get_settings_all(service: SettingsSvc):
    return service.get_all()


@router.put("/site", response_model=SiteSettings)
def put_site(body: SiteSettings, service: SettingsSvc):
    return service.update("site", body)


@router.put("/about", response_model=AboutSettings)
def put_about(body: AboutSettings, service: SettingsSvc):
    return service.update("about", body)


@router.put("/social", response_model=SocialSettings)
def put_social(body: SocialSettings, service: SettingsSvc):
    return service.update("social", body)


@router.put("/seo", response_model=SeoSettings)
def put_seo(body: SeoSettings, service: SettingsSvc):
    return service.update("seo", body)


@router.patch("/profile", response_model=UserOut, dependencies=[Depends(account_rate_limit)])
def update_profile(body: ProfileUpdate, service: AccountSvc, user: CurrentAdmin):
    return service.update_email(user, body.email, body.current_password)


@router.post("/password", status_code=204, dependencies=[Depends(account_rate_limit)])
def change_password(body: PasswordChange, service: AccountSvc, user: CurrentAdmin):
    service.change_password(user, body.current_password, body.new_password)
    return Response(status_code=204)
