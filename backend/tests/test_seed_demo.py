"""El seed de ejemplo crea contenido válido, publica posts visibles y es idempotente."""

from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import app.models  # noqa: F401
from app.core.config import get_settings
from app.core.security import hash_password
from app.db.base import Base
from app.models.career import CareerEntry
from app.models.post import Post
from app.models.project import Project
from app.models.setting import Setting
from app.models.tag import Tag
from app.models.user import User
from scripts import seed_demo


def _session_factory():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    return sessionmaker(bind=engine, expire_on_commit=False)


def _counts(Session):
    with Session() as db:
        return {
            m.__name__: db.scalar(select(func.count()).select_from(m))
            for m in (Tag, Post, Project, CareerEntry, Setting)
        }


def test_seed_demo_creates_content_and_is_idempotent(monkeypatch, capsys):
    Session = _session_factory()
    monkeypatch.setattr(seed_demo, "SessionLocal", Session)
    with Session() as db:
        db.add(User(email=get_settings().admin_email, password_hash=hash_password("x" * 12)))
        db.commit()

    seed_demo.main()
    first = _counts(Session)
    assert first == {"Tag": 4, "Post": 3, "Project": 2, "CareerEntry": 3, "Setting": 4}

    with Session() as db:
        posts = list(db.scalars(select(Post)))
        assert all(p.status == "published" and p.published_at for p in posts)
        assert all("<script" not in p.content_html for p in posts)
        assert all(p.tags for p in posts)

    seed_demo.main()  # segunda vez: no duplica
    assert _counts(Session) == first
    assert "ya existían" in capsys.readouterr().out


def test_seed_demo_requires_admin(monkeypatch):
    import pytest

    monkeypatch.setattr(seed_demo, "SessionLocal", _session_factory())
    with pytest.raises(SystemExit):
        seed_demo.main()
