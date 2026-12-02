"""Sanitización de HTML (prevención de XSS) y utilidades de texto.

Lista blanca estricta: nada de <script>, <style>, <iframe>, manejadores on*, ni `style`.
Alineación/color/resaltado deben expresarse con `class` (el editor lo hará así, fase 7).
"""

import math
import re
import unicodedata
from collections.abc import Callable

import bleach

ALLOWED_TAGS = {
    "p",
    "br",
    "hr",
    "h1",
    "h2",
    "h3",
    "h4",
    "strong",
    "b",
    "em",
    "i",
    "u",
    "s",
    "del",
    "mark",
    "blockquote",
    "ul",
    "ol",
    "li",
    "code",
    "pre",
    "a",
    "img",
    "span",
    "table",
    "thead",
    "tbody",
    "tr",
    "th",
    "td",
}
_CLASS = {"class"}
_ATTRS = {
    "a": {"href", "title", "target"},
    "img": {"src", "alt", "title", "width", "height"},
    "p": _CLASS,
    "h1": _CLASS,
    "h2": _CLASS,
    "h3": _CLASS,
    "h4": _CLASS,
    "span": _CLASS,
    "mark": _CLASS,
    "code": _CLASS,
    "pre": _CLASS,
    "blockquote": _CLASS,
    "ul": {"class", "data-type"},
    "li": {"data-checked"},
    "ol": {"start"},
    "th": {"colspan", "rowspan"},
    "td": {"colspan", "rowspan"},
}
ALLOWED_ATTRIBUTES = {tag: sorted(attrs) for tag, attrs in _ATTRS.items()}
ALLOWED_SCHEMES = ["http", "https", "mailto"]  # bloquea javascript: y data:

# bleach conserva el texto de las etiquetas que elimina; <script>/<style> se quitan completos antes.
_DROP_BLOCKS = re.compile(r"<(script|style)\b[^>]*>.*?</\1\s*>", re.IGNORECASE | re.DOTALL)


def sanitize_html(html: str) -> str:
    cleaned = bleach.clean(
        _DROP_BLOCKS.sub("", html),
        tags=sorted(ALLOWED_TAGS),
        attributes=ALLOWED_ATTRIBUTES,
        protocols=ALLOWED_SCHEMES,
        strip=True,
        strip_comments=True,
    )
    # Tras bleach, todo "<a " es una etiqueta real (el "<" de texto sale escapado como &lt;).
    return cleaned.replace("<a ", '<a rel="noopener noreferrer" ')


def html_to_text(html: str) -> str:
    return bleach.clean(_DROP_BLOCKS.sub("", html), tags=[], strip=True)


def reading_minutes(html: str, wpm: int = 200) -> int:
    words = len(html_to_text(html).split())
    return max(1, math.ceil(words / wpm))


def slugify(text: str, max_len: int = 80) -> str:
    ascii_text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_text.lower()).strip("-")
    return slug[:max_len].strip("-")


def unique_slug(base: str, exists: Callable[[str], bool], fallback: str = "post") -> str:
    base = base or fallback
    slug, n = base, 2
    while exists(slug):
        slug = f"{base[:190]}-{n}"
        n += 1
    return slug
