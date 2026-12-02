from typing import Annotated
from urllib.parse import urlparse

from pydantic import AfterValidator, Field, StringConstraints


def _http_url(value: str) -> str:
    value = value.strip()
    parsed = urlparse(value)
    # Solo http(s): bloquea javascript:, data:, etc. cuando la URL se muestre como enlace.
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise ValueError("Debe ser una URL http(s) válida")
    return value


HttpUrlStr = Annotated[str, Field(max_length=500), AfterValidator(_http_url)]
ShortText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]
