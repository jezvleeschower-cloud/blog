"""Métricas del panel: traduce rangos de fechas a la consulta de tráfico y cruza las rutas
`/blog/<slug>` con las publicaciones del CMS para mostrar títulos."""

from __future__ import annotations

import uuid
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import NotFoundError, ValidationFailed
from app.integrations.metrics_navigation import Granularity, MetricsProvider, Traffic
from app.repositories.post_repository import PostRepository

POST_PREFIX = "/blog/"
MAX_DAYS = 366
MAX_HOUR_DAYS = 7
TOP = 10


def post_path(slug: str) -> str:
    """Ruta pública de una publicación: es lo que el beacon registra como `path`."""
    return f"{POST_PREFIX}{slug}"


class MetricsService:
    def __init__(self, db: Session, provider: MetricsProvider):
        self.posts = PostRepository(db)
        self.provider = provider
        s = get_settings()
        self.site = s.metrics_site
        self.tz = ZoneInfo(s.metrics_timezone)

    # ---- rango -----------------------------------------------------------------
    def resolve_range(
        self, start: date | None, end: date | None, granularity: Granularity
    ) -> tuple[date, date, datetime, datetime]:
        """Fechas inclusivas en la zona del sitio → [inicio, fin) en datetimes con zona.
        Por defecto: los últimos 30 días (o 7 si el grano es por hora)."""
        today = datetime.now(self.tz).date()
        end = end or today
        start = start or end - timedelta(days=(MAX_HOUR_DAYS if granularity == "hour" else 30) - 1)
        if start > end:
            raise ValidationFailed("La fecha inicial debe ser anterior o igual a la final")
        days = (end - start).days + 1
        if days > MAX_DAYS:
            raise ValidationFailed(f"El rango máximo es de {MAX_DAYS} días")
        if granularity == "hour" and days > MAX_HOUR_DAYS:
            raise ValidationFailed(f"El detalle por hora solo admite hasta {MAX_HOUR_DAYS} días")
        lo = datetime.combine(start, time.min, self.tz)
        hi = datetime.combine(end + timedelta(days=1), time.min, self.tz)
        return start, end, lo, hi

    @staticmethod
    def _range(start: date, end: date, granularity: str) -> dict:
        return {"start": start, "end": end, "granularity": granularity}

    @staticmethod
    def _series(t: Traffic) -> list[dict]:
        return [
            {"bucket": p.bucket, "pageviews": p.pageviews, "sessions": p.sessions} for p in t.series
        ]

    @staticmethod
    def _totals(t: Traffic) -> dict:
        return {
            "pageviews": t.pageviews,
            "sessions": t.sessions,
            "unique_visitors": t.unique_visitors,
        }

    # ---- consultas ---------------------------------------------------------------
    def overview(self, start: date | None, end: date | None, granularity: Granularity) -> dict:
        start, end, lo, hi = self.resolve_range(start, end, granularity)
        t = self.provider.traffic(self.site, lo, hi, granularity)

        post_views = {
            path[len(POST_PREFIX) :]: views
            for path, views in t.by_path
            if path.startswith(POST_PREFIX) and len(path) > len(POST_PREFIX)
        }
        found = {p.slug: p for p in self.posts.by_slugs(list(post_views))}
        top_posts = sorted(
            (
                {
                    "post_id": found[slug].id,
                    "slug": slug,
                    "title": found[slug].title,
                    "views": views,
                }
                for slug, views in post_views.items()
                if slug in found  # rutas de posts que ya no existen (o 404) no cuentan
            ),
            key=lambda r: -r["views"],
        )[:TOP]

        return {
            "range": self._range(start, end, granularity),
            "totals": self._totals(t),
            "series": self._series(t),
            "top_pages": [{"key": k, "views": v} for k, v in t.by_path[:TOP]],
            "top_posts": top_posts,
            "referrers": [{"key": k, "views": v} for k, v in t.by_referrer[:TOP]],
            "completeness": t.completeness,
            "data_until": t.data_until,
        }

    def post(
        self, post_id: uuid.UUID, start: date | None, end: date | None, granularity: Granularity
    ) -> dict:
        post = self.posts.get(post_id)
        if not post:
            raise NotFoundError("Publicación no encontrada")
        start, end, lo, hi = self.resolve_range(start, end, granularity)
        path = post_path(post.slug)
        t = self.provider.traffic(self.site, lo, hi, granularity, path=path)
        return {
            "post_id": post.id,
            "slug": post.slug,
            "path": path,
            "range": self._range(start, end, granularity),
            "totals": self._totals(t),
            "series": self._series(t),
            "referrers": [{"key": k, "views": v} for k, v in t.by_referrer[:TOP]],
            "completeness": t.completeness,
            "data_until": t.data_until,
        }
