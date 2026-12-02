// Defensa en profundidad contra XSS: el HTML de un post se vuelve a sanear en el navegador.
import { describe, expect, it } from "vitest";
import { sanitizeHtml } from "../lib/sanitize";

describe("sanitizeHtml", () => {
  it("elimina scripts, manejadores on* y URLs javascript:", () => {
    const out = sanitizeHtml(
      `<p onclick="alert(1)">hola</p><script>alert(2)</script><img src="x" onerror="alert(3)"><a href="javascript:alert(4)">x</a>`,
    );
    expect(out).not.toMatch(/script|onclick|onerror|javascript:/i);
    expect(out).toContain("<p>hola</p>");
  });

  it("quita style e iframes pero conserva las clases de formato del editor", () => {
    const out = sanitizeHtml(
      `<p class="text-center" style="color:red">a</p><mark class="hl-yellow">b</mark><iframe src="https://x"></iframe>`,
    );
    expect(out).toContain('class="text-center"');
    expect(out).toContain('class="hl-yellow"');
    expect(out).not.toMatch(/style=|iframe/);
  });

  it("abre los enlaces externos en otra pestaña sin acceso a window.opener", () => {
    const div = document.createElement("div");
    div.innerHTML = sanitizeHtml(`<a href="https://example.com">ext</a><a href="/blog/x">int</a>`);
    const [ext, int] = div.querySelectorAll("a");
    expect(ext).toHaveAttribute("target", "_blank");
    expect(ext.getAttribute("rel")).toContain("noopener");
    expect(int).not.toHaveAttribute("target");
  });
});
