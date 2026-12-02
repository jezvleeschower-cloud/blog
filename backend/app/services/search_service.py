"""Buscador global estilo `grep`: publicaciones, proyectos y carrera, con fragmento y posiciones."""
from datetime import UTC, datetime
from html import unescape

from sqlalchemy.orm import Session

from app.core.pagination import PageParams
from app.core.sanitize import html_to_text
from app.core.search import make_snippet
from app.repositories.career_repository import CareerRepository
from app.repositories.post_repository import PostRepository
from app.repositories.project_repository import ProjectRepository

MAX_PER_SECTION = 10
CANDIDATES = 50


def _first_hit(fields: list[tuple[str, str]], query: str):
    """Primer campo (en orden de prioridad) donde aparece la consulta."""
    for name, text in fields:
        found = make_snippet(text, query)
        if found:
            return name, found[0], found[1]
    return None


class SearchService:
    def __init__(self, db: Session):
        self.posts = PostRepository(db)
        self.projects = ProjectRepository(db)
        self.career = CareerRepository(db)

    def search(self, query: str) -> dict:
        query = query.strip()
        posts, projects, career = [], [], []

        candidates, _ = self.posts.search(
            PageParams(1, CANDIDATES), q=query, body=True, public_now=datetime.now(UTC),
            sort="published_at", order="desc",
        )
        for p in candidates:
            # El filtro SQL mira el HTML crudo (puede coincidir con nombres de etiquetas);
            # aquí se confirma contra el texto visible.
            body = unescape(html_to_text(p.content_html))
            hit = _first_hit([("title", p.title), ("excerpt", p.excerpt), ("content", body)], query)
            if hit:
                posts.append(self._hit("post", p.slug, p.title, hit))

        for pr in self.projects.all_visible():
            hit = _first_hit(
                [("title", pr.title), ("description", pr.description),
                 ("technologies", ", ".join(pr.technologies))], query,
            )
            if hit:
                projects.append(self._hit("project", str(pr.id), pr.title, hit))

        for c in self.career.all_visible():
            title = f"{c.role} · {c.organization}"
            hit = _first_hit([("title", title), ("description", c.description)], query)
            if hit:
                career.append(self._hit("career", str(c.id), title, hit))

        sections = {
            "posts": posts[:MAX_PER_SECTION],
            "projects": projects[:MAX_PER_SECTION],
            "career": career[:MAX_PER_SECTION],
        }
        total = sum(len(v) for v in sections.values())
        return {"query": query, "total": total, "sections": sections}

    @staticmethod
    def _hit(kind: str, ref: str, title: str, hit) -> dict:
        field, snippet, matches = hit
        return {"kind": kind, "ref": ref, "title": title, "field": field,
                "snippet": snippet, "matches": matches}
