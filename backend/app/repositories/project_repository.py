from __future__ import annotations

import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.pagination import PageParams, escape_like
from app.models.project import Project


class ProjectRepository:
    def __init__(self, db: Session):
        self.db = db

    def get(self, project_id: uuid.UUID) -> Project | None:
        return self.db.get(Project, project_id)

    def get_many(self, ids: list[uuid.UUID]) -> list[Project]:
        return list(self.db.scalars(select(Project).where(Project.id.in_(ids))))

    def list(
        self, pg: PageParams, q: str | None, visible: bool | None
    ) -> tuple[list[Project], int]:
        stmt = select(Project)
        if q:
            stmt = stmt.where(Project.title.ilike(f"%{escape_like(q)}%", escape="\\"))
        if visible is not None:
            stmt = stmt.where(Project.visible == visible)
        total = self.db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
        stmt = stmt.order_by(Project.sort_order, Project.created_at.desc(), Project.id)
        return list(self.db.scalars(stmt.offset(pg.offset).limit(pg.page_size))), total

    def all_visible(self, limit: int = 200) -> list[Project]:
        stmt = (
            select(Project)
            .where(Project.visible.is_(True))
            .order_by(Project.sort_order, Project.created_at.desc(), Project.id)
            .limit(limit)
        )
        return list(self.db.scalars(stmt))

    def next_sort_order(self) -> int:
        current = self.db.scalar(select(func.max(Project.sort_order)))
        return 0 if current is None else current + 1

    def add(self, project: Project) -> Project:
        self.db.add(project)
        self.db.commit()
        self.db.refresh(project)
        return project

    def save(self, project: Project) -> Project:
        self.db.commit()
        self.db.refresh(project)
        return project

    def delete(self, project: Project) -> None:
        self.db.delete(project)
        self.db.commit()
