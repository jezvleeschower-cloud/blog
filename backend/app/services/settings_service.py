from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.errors import ValidationFailed
from app.repositories.media_repository import MediaRepository
from app.repositories.setting_repository import SettingRepository
from app.schemas.settings import (
    AboutSettings,
    AllSettings,
    SeoSettings,
    SiteSettings,
    SocialSettings,
)

SECTIONS: dict[str, type[BaseModel]] = {
    "site": SiteSettings,
    "about": AboutSettings,
    "social": SocialSettings,
    "seo": SeoSettings,
}


class SettingsService:
    def __init__(self, db: Session):
        self.repo = SettingRepository(db)
        self.media = MediaRepository(db)

    def _load(self, key: str):
        model = SECTIONS[key]
        row = self.repo.get(key)
        return model.model_validate(row.value) if row else model()

    def get_all(self) -> AllSettings:
        return AllSettings(
            site=self._load("site"), about=self._load("about"),
            social=self._load("social"), seo=self._load("seo"),
        )

    def update(self, key: str, data: BaseModel) -> BaseModel:
        for field in ("photo_media_id", "og_image_media_id"):
            media_id = getattr(data, field, None)
            if media_id and not self.media.get(media_id):
                raise ValidationFailed("La imagen indicada no existe")
        self.repo.upsert(key, data.model_dump(mode="json"))
        return data

    def public_about(self) -> dict:
        """Devuelve un dict con los objetos Media (ORM); FastAPI lo valida contra PublicAbout."""
        about = self._load("about")
        seo = self._load("seo")
        photo = self.media.get(about.photo_media_id) if about.photo_media_id else None
        og = self.media.get(seo.og_image_media_id) if seo.og_image_media_id else None
        return {
            "site": self._load("site").model_dump(),
            "about": {**about.model_dump(exclude={"photo_media_id"}), "photo": photo},
            "social": self._load("social").model_dump(),
            "seo": {**seo.model_dump(exclude={"og_image_media_id"}), "og_image": og},
        }
