import uuid

from sqlalchemy.orm import Session

from app.core.errors import NotFoundError, ValidationFailed
from app.core.pagination import PageParams
from app.models.career import CareerEntry
from app.repositories.career_repository import CareerRepository
from app.schemas.career import CareerCreate, CareerUpdate


class CareerService:
    def __init__(self, db: Session):
        self.repo = CareerRepository(db)

    def _get(self, entry_id: uuid.UUID) -> CareerEntry:
        entry = self.repo.get(entry_id)
        if not entry:
            raise NotFoundError("Hito no encontrado")
        return entry

    def list_admin(self, pg: PageParams, q, entry_type, visible):
        return self.repo.list(pg, q, entry_type, visible)

    def list_public(self) -> list[CareerEntry]:
        return self.repo.all_visible()

    def get(self, entry_id: uuid.UUID) -> CareerEntry:
        return self._get(entry_id)

    def create(self, data: CareerCreate) -> CareerEntry:
        return self.repo.add(CareerEntry(**data.model_dump()))

    def update(self, entry_id: uuid.UUID, data: CareerUpdate) -> CareerEntry:
        entry = self._get(entry_id)
        fields = data.model_dump(exclude_unset=True)
        for key in ("type", "organization", "role", "start_date", "description", "visible"):
            if fields.get(key) is not None:
                setattr(entry, key, fields[key])
        if "end_date" in fields:  # null explícito = actualidad
            entry.end_date = fields["end_date"]
        if entry.end_date and entry.end_date < entry.start_date:
            self.repo.db.rollback()
            raise ValidationFailed("La fecha de fin no puede ser anterior a la de inicio")
        return self.repo.save(entry)

    def delete(self, entry_id: uuid.UUID) -> None:
        self.repo.delete(self._get(entry_id))
