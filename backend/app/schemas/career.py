import uuid
from datetime import date
from typing import Literal, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator

CareerType = Literal["work", "education", "certification", "achievement"]


class CareerCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    type: CareerType
    organization: str = Field(min_length=1, max_length=120)
    role: str = Field(min_length=1, max_length=120)
    start_date: date
    end_date: date | None = None  # null = actualidad
    description: str = Field(default="", max_length=3000)
    visible: bool = True

    @model_validator(mode="after")
    def _dates(self) -> Self:
        if self.end_date and self.end_date < self.start_date:
            raise ValueError("La fecha de fin no puede ser anterior a la de inicio")
        return self


class CareerUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    type: CareerType | None = None
    organization: str | None = Field(default=None, min_length=1, max_length=120)
    role: str | None = Field(default=None, min_length=1, max_length=120)
    start_date: date | None = None
    end_date: date | None = None  # null explícito = actualidad
    description: str | None = Field(default=None, max_length=3000)
    visible: bool | None = None


class CareerPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    type: str
    organization: str
    role: str
    start_date: date
    end_date: date | None
    description: str


class CareerOut(CareerPublic):
    visible: bool
