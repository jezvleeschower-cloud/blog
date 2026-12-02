import uuid

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.schemas._types import HttpUrlStr, ShortText
from app.schemas.media import MediaOut

_cfg = ConfigDict(str_strip_whitespace=True)


class SiteSettings(BaseModel):
    model_config = _cfg
    title: str = Field(default="Mi blog", min_length=1, max_length=100)
    tagline: str = Field(default="", max_length=200)
    description: str = Field(default="", max_length=300)


class AboutBase(BaseModel):
    model_config = _cfg
    display_name: str = Field(default="", max_length=100)
    headline: str = Field(default="", max_length=200)
    bio: str = Field(default="", max_length=5000)
    skills: list[ShortText] = Field(default_factory=list, max_length=50)
    contact_email: EmailStr | None = None
    location: str = Field(default="", max_length=100)


class AboutSettings(AboutBase):
    photo_media_id: uuid.UUID | None = None


class AboutPublic(AboutBase):
    model_config = ConfigDict(str_strip_whitespace=True, from_attributes=True)
    photo: MediaOut | None = None


class SocialSettings(BaseModel):
    github: HttpUrlStr | None = None
    linkedin: HttpUrlStr | None = None
    x: HttpUrlStr | None = None
    instagram: HttpUrlStr | None = None
    youtube: HttpUrlStr | None = None
    website: HttpUrlStr | None = None


class SeoBase(BaseModel):
    model_config = _cfg
    default_title: str = Field(default="", max_length=70)
    default_description: str = Field(default="", max_length=160)
    indexable: bool = True


class SeoSettings(SeoBase):
    og_image_media_id: uuid.UUID | None = None


class SeoPublic(SeoBase):
    model_config = ConfigDict(str_strip_whitespace=True, from_attributes=True)
    og_image: MediaOut | None = None


class AllSettings(BaseModel):
    site: SiteSettings
    about: AboutSettings
    social: SocialSettings
    seo: SeoSettings


class PublicAbout(BaseModel):
    site: SiteSettings
    about: AboutPublic
    social: SocialSettings
    seo: SeoPublic


class ProfileUpdate(BaseModel):
    email: EmailStr
    current_password: str = Field(min_length=1, max_length=128)


class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=12, max_length=128)
