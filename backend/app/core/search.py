import re


def make_snippet(text: str, query: str, radius: int = 60) -> tuple[str, list[list[int]]] | None:
    """Devuelve (fragmento, [[inicio, fin], ...]) con las coincidencias del fragmento, o None.
    Búsqueda literal e insensible a mayúsculas (query escapada: no es regex)."""
    text = " ".join(text.split())  # colapsa saltos y espacios
    pattern = re.compile(re.escape(query), re.IGNORECASE)
    first = pattern.search(text)
    if not first:
        return None
    start = max(0, first.start() - radius)
    end = min(len(text), first.end() + radius)
    prefix = "…" if start > 0 else ""
    suffix = "…" if end < len(text) else ""
    snippet = prefix + text[start:end] + suffix
    matches = [[m.start(), m.end()] for m in pattern.finditer(snippet)]
    return snippet, matches
