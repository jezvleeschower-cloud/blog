import uuid

from sqlalchemy.orm import Session

from app.core.errors import NotFoundError, ValidationFailed
from app.core.pagination import PageParams
from app.models.media import Media
from app.models.project import Project
from app.repositories.media_repository import MediaRepository
from app.repositories.project_repository import ProjectRepository
from app.schemas.project import ProjectCreate, ProjectUpdate


class ProjectService:
    def __init__(self, db: Session):
        self.repo = ProjectRepository(db)
        self.media = MediaRepository(db)

    def _get(self, project_id: uuid.UUID) -> Project:
        project = self.repo.get(project_id)
        if not project:
            raise NotFoundError("Proyecto no encontrado")
        return project

    def _image(self, media_id: uuid.UUID | None) -> Media | None:
        if media_id is None:
            return None
        media = self.media.get(media_id)
        if not media:
            raise ValidationFailed("La imagen no existe")
        return media

    def list_admin(self, pg: PageParams, q: str | None, visible: bool | None):
        return self.repo.list(pg, q, visible)

    def list_public(self) -> list[Project]:
        return self.repo.all_visible()

    def get(self, project_id: uuid.UUID) -> Project:
        return self._get(project_id)

    def create(self, data: ProjectCreate) -> Project:
        project = Project(
            title=data.title,
            description=data.description,
            technologies=data.technologies,
            demo_url=data.demo_url,
            repo_url=data.repo_url,
            visible=data.visible,
            sort_order=data.sort_order if data.sort_order is not None else self.repo.next_sort_order(),
        )
        project.image = self._image(data.image_media_id)
        return self.repo.add(project)

    def update(self, project_id: uuid.UUID, data: ProjectUpdate) -> Project:
        project = self._get(project_id)
        fields = data.model_dump(exclude_unset=True)
        for key in ("title", "description", "technologies", "visible", "sort_order"):
            if fields.get(key) is not None:
                setattr(project, key, fields[key])
        for key in ("demo_url", "repo_url"):  # null explícito = quitar el enlace
            if key in fields:
                setattr(project, key, fields[key])
        if "image_media_id" in fields:
            project.image = self._image(fields["image_media_id"])
        return self.repo.save(project)

    def reorder(self, ids: list[uuid.UUID]) -> None:
        if len(set(ids)) != len(ids):
            raise ValidationFailed("La lista contiene ids repetidos")
        projects = {p.id: p for p in self.repo.get_many(ids)}
        if len(projects) != len(ids):
            raise ValidationFailed("Uno o más proyectos no existen")
        for position, project_id in enumerate(ids):
            projects[project_id].sort_order = position
        self.repo.db.commit()

    def delete(self, project_id: uuid.UUID) -> None:
        self.repo.delete(self._get(project_id))
