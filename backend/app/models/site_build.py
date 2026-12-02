import uuid

from sqlalchemy import String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin


class SiteBuild(TimestampMixin, Base):
    """Registro local de cada compilación pedida al generador de sitios."""

    __tablename__ = "site_builds"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    kind: Mapped[str] = mapped_column(String(20))  # post | section
    ref: Mapped[str] = mapped_column(
        String(200), index=True
    )  # slug del post o nombre de la sección
    engine: Mapped[str] = mapped_column(String(20), default="astro")
    status: Mapped[str] = mapped_column(String(20), default="PENDING")
    generator_page_id: Mapped[str | None] = mapped_column(String(100), default=None)
    generator_build_id: Mapped[str | None] = mapped_column(String(100), default=None)
    error: Mapped[str | None] = mapped_column(Text, default=None)
