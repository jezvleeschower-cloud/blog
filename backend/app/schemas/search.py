from typing import Literal

from pydantic import BaseModel


class SearchHit(BaseModel):
    kind: Literal["post", "project", "career"]
    ref: str                    # slug (post) o id (project/career)
    title: str
    field: str                  # dónde coincidió: title | excerpt | content | description | technologies
    snippet: str                # fragmento de texto plano con contexto
    matches: list[list[int]]    # [inicio, fin) de cada coincidencia DENTRO del snippet (para resaltar)


class SearchSections(BaseModel):
    posts: list[SearchHit]
    projects: list[SearchHit]
    career: list[SearchHit]


class SearchResponse(BaseModel):
    query: str
    total: int
    sections: SearchSections
