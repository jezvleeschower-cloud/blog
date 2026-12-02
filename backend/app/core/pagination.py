from dataclasses import dataclass
from math import ceil
from typing import Annotated

from fastapi import Depends, Query


@dataclass
class PageParams:
    page: int
    page_size: int

    @property
    def offset(self) -> int:
        return (self.page - 1) * self.page_size


def page_params(
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
) -> PageParams:
    return PageParams(page, page_size)


Pagination = Annotated[PageParams, Depends(page_params)]


def make_page(items: list, total: int, pg: PageParams) -> dict:
    """Devuelve un dict; FastAPI lo valida contra Page[T] (con from_attributes)."""
    pages = ceil(total / pg.page_size) if total else 0
    return {
        "items": items,
        "total": total,
        "page": pg.page,
        "page_size": pg.page_size,
        "pages": pages,
    }


def escape_like(q: str) -> str:
    return q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
