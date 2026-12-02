// El editor debe producir solo HTML que el backend acepta: clases de una paleta fija, nunca style.
import { afterEach, describe, expect, it } from "vitest";
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { HighlightClass, TextAlignClass, TextColorClass, isSafeHref } from "../features/admin/editor/extensions";

let editor: Editor | null = null;
const make = (content: string) =>
  (editor = new Editor({ extensions: [StarterKit, TextAlignClass, TextColorClass, HighlightClass], content }));

afterEach(() => editor?.destroy());

describe("isSafeHref", () => {
  it.each([
    ["https://example.com", true],
    ["http://example.com", true],
    ["mailto:yo@example.com", true],
    ["/blog/post", true],
    ["#seccion", true],
    ["javascript:alert(1)", false],
    ["JaVaScRiPt:alert(1)", false],
    ["data:text/html,<script>", false],
    ["//evil.example", false],
    ["ftp://x", false],
  ])("%s → %s", (url, ok) => expect(isSafeHref(url)).toBe(ok));
});

describe("extensiones con clases", () => {
  it("alineación: clase text-*, nunca style", () => {
    const e = make("<p>hola</p>");
    e.commands.selectAll();
    e.commands.setTextAlign("center");
    expect(e.getHTML()).toBe('<p class="text-center">hola</p>');
    e.commands.setTextAlign("left"); // izquierda es el valor por defecto: sin clase
    expect(e.getHTML()).toBe("<p>hola</p>");
  });

  it("color y resaltado solo aceptan la paleta", () => {
    const e = make("<p>hola</p>");
    e.commands.selectAll();
    expect(e.commands.setTextColor("rojo-inventado")).toBe(false);
    e.commands.setTextColor("red");
    e.commands.setHighlight({ color: "green" });
    const html = e.getHTML();
    expect(html).toContain('class="tc-red"');
    expect(html).toContain('class="hl-green"');
    expect(html).not.toContain("style");
  });

  it("al pegar HTML con style o clases desconocidas, se descartan", () => {
    const e = make(
      '<p style="text-align:right" class="text-justify evil">a <span class="tc-blue" style="color:#f00">b</span> ' +
        '<span class="tc-hacker">c</span> <mark data-color="#000" style="background:#000">d</mark></p>',
    );
    const html = e.getHTML();
    expect(html).not.toContain("style");
    expect(html).not.toContain("evil");
    expect(html).not.toContain("tc-hacker");
    expect(html).toContain('<p class="text-justify">');
    expect(html).toContain('<span class="tc-blue">b</span>');
    expect(html).toContain('<mark class="hl-yellow">d</mark>'); // color inválido → amarillo
  });
});
