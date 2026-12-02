from __future__ import annotations

import uuid

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.pagination import PageParams, escape_like
from app.models.career import CareerEntry


class CareerRepository:
    def __init__(self, db: Session):
        self.db = db

    def get(self, entry_id: uuid.UUID) -> CareerEntry | None:
        return self.db.get(CareerEntry, entry_id)

    def list(
        self, pg: PageParams, q: str | None, entry_type: str | None, visible: bool | None
    ) -> tuple[list[CareerEntry], int]:
        stmt = select(CareerEntry)
        if q:
            pattern = f"%{escape_like(q)}%"
            stmt = stmt.where(
                or_(
                    CareerEntry.organization.ilike(pattern, escape="\\"),
                    CareerEntry.role.ilike(pattern, escape="\\"),
                )
            )
        if entry_type:
            stmt = stmt.where(CareerEntry.type == entry_type)
        if visible is not None:
            stmt = stmt.where(CareerEntry.visible == visible)
        total = self.db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
        stmt = stmt.order_by(CareerEntry.start_date.desc(), CareerEntry.id)
        return list(self.db.scalars(stmt.offset(pg.offset).limit(pg.page_size))), total

    def all_visible(self, limit: int = 200) -> list[CareerEntry]:
        stmt = (
            select(CareerEntry)
            .where(CareerEntry.visible.is_(True))
            .order_by(CareerEntry.start_date.desc(), CareerEntry.id)
            .limit(limit)
        )
        return list(self.db.scalars(stmt))

    def add(self, entry: CareerEntry) -> CareerEntry:
        self.db.add(entry)
        self.db.commit()
        self.db.refresh(entry)
        return entry

    def save(self, entry: CareerEntry) -> CareerEntry:
        self.db.commit()
        self.db.refresh(entry)
        return entry

    def delete(self, entry: CareerEntry) -> None:
        self.db.delete(entry)
        self.db.commit()
