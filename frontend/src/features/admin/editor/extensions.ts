// Extensiones propias del editor. El backend elimina el atributo `style` (prevención de XSS),
// así que alineación, color de texto y resaltado se guardan como CLASES con nombres de una
// paleta fija. Cualquier otro valor que llegue (p. ej. pegado de otra web) se descarta.
import { Extension, Mark, mergeAttributes } from "@tiptap/core";
import Highlight from "@tiptap/extension-highlight";

/** Enlaces aceptados: http(s), mailto y rutas internas. Nunca javascript: ni data:. */
export function isSafeHref(url: string): boolean {
  return /^(https?:\/\/|mailto:|\/(?!\/)|#)/i.test(url.trim());
}

export const ALIGNMENTS = ["left", "center", "right", "justify"] as const;
export type Alignment = (typeof ALIGNMENTS)[number];

export const TEXT_COLORS = [
  { name: "red", label: "Rojo" },
  { name: "orange", label: "Naranja" },
  { name: "green", label: "Verde" },
  { name: "blue", label: "Azul" },
  { name: "purple", label: "Morado" },
  { name: "gray", label: "Gris" },
] as const;

export const HIGHLIGHTS = [
  { name: "yellow", label: "Amarillo" },
  { name: "green", label: "Verde" },
  { name: "blue", label: "Azul" },
  { name: "pink", label: "Rosa" },
  { name: "orange", label: "Naranja" },
] as const;

const colorNames = new Set<string>(TEXT_COLORS.map((c) => c.name));
const highlightNames = new Set<string>(HIGHLIGHTS.map((c) => c.name));

/** Lee "prefijo-nombre" de la lista de clases, solo si el nombre está permitido. */
function classValue(el: HTMLElement, prefix: string, allowed: Set<string>): string | null {
  for (const c of el.classList) {
    if (c.startsWith(prefix) && allowed.has(c.slice(prefix.length))) return c.slice(prefix.length);
  }
  return null;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    textAlignClass: {
      setTextAlign: (alignment: Alignment) => ReturnType;
      unsetTextAlign: () => ReturnType;
    };
    textColorClass: {
      setTextColor: (color: string) => ReturnType;
      unsetTextColor: () => ReturnType;
    };
  }
}

/** Alineación de párrafos y encabezados con class="text-center" (no style="text-align"). */
export const TextAlignClass = Extension.create({
  name: "textAlignClass",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph", "heading"],
        attributes: {
          textAlign: {
            default: null,
            parseHTML: (el) => classValue(el, "text-", new Set(ALIGNMENTS)),
            renderHTML: (attrs) => (attrs.textAlign && attrs.textAlign !== "left" ? { class: `text-${attrs.textAlign}` } : {}),
          },
        },
      },
    ];
  },
  addCommands() {
    return {
      setTextAlign:
        (alignment) =>
        ({ commands }) =>
          ALIGNMENTS.includes(alignment) &&
          ["paragraph", "heading"].map((t) => commands.updateAttributes(t, { textAlign: alignment })).some(Boolean),
      unsetTextAlign:
        () =>
        ({ commands }) =>
          ["paragraph", "heading"].map((t) => commands.resetAttributes(t, "textAlign")).some(Boolean),
    };
  },
  addKeyboardShortcuts() {
    return {
      "Mod-Shift-l": () => this.editor.commands.setTextAlign("left"),
      "Mod-Shift-e": () => this.editor.commands.setTextAlign("center"),
      "Mod-Shift-r": () => this.editor.commands.setTextAlign("right"),
      "Mod-Shift-j": () => this.editor.commands.setTextAlign("justify"),
    };
  },
});

/** Color de texto: <span class="tc-red">. */
export const TextColorClass = Mark.create({
  name: "textColor",
  addAttributes() {
    return {
      color: {
        default: null,
        parseHTML: (el) => classValue(el, "tc-", colorNames),
        renderHTML: (attrs) => (attrs.color ? { class: `tc-${attrs.color}` } : {}),
      },
    };
  },
  parseHTML() {
    return [{ tag: "span", getAttrs: (el) => (classValue(el as HTMLElement, "tc-", colorNames) ? null : false) }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes), 0];
  },
  addCommands() {
    return {
      setTextColor:
        (color) =>
        ({ commands }) =>
          colorNames.has(color) && commands.setMark(this.name, { color }),
      unsetTextColor:
        () =>
        ({ commands }) =>
          commands.unsetMark(this.name),
    };
  },
});

/** Resaltado: <mark class="hl-yellow"> en lugar de style/data-color. */
export const HighlightClass = Highlight.extend({
  addAttributes() {
    return {
      color: {
        default: "yellow",
        parseHTML: (el) => classValue(el, "hl-", highlightNames) ?? "yellow",
        renderHTML: (attrs) => ({ class: `hl-${highlightNames.has(attrs.color) ? attrs.color : "yellow"}` }),
      },
    };
  },
}).configure({ multicolor: true });
