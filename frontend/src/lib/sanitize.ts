import DOMPurify from "dompurify";

// El backend ya sanea el HTML al guardarlo; aquí se vuelve a sanear antes de insertarlo
// (defensa en profundidad contra XSS). Sin `style`: alineación y color van por clases.
export function sanitizeHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ["style", "form", "input", "button", "iframe", "object", "embed"],
    FORBID_ATTR: ["style"],
  });
}

// Todos los enlaces externos del contenido se abren en otra pestaña sin dar acceso a window.opener.
DOMPurify.addHook("afterSanitizeAttributes", (node) => {
  if (node.tagName === "A" && node.getAttribute("href")?.startsWith("http")) {
    node.setAttribute("target", "_blank");
    node.setAttribute("rel", "noopener noreferrer");
  }
});
