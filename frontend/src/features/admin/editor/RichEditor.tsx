import { useRef, useState } from "react";
import { EditorContent, useEditor, type JSONContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import Image from "@tiptap/extension-image";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import { CharacterCount, Placeholder } from "@tiptap/extensions";
import { createLowlight } from "lowlight";
import bash from "highlight.js/lib/languages/bash";
import css from "highlight.js/lib/languages/css";
import go from "highlight.js/lib/languages/go";
import java from "highlight.js/lib/languages/java";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import plaintext from "highlight.js/lib/languages/plaintext";
import python from "highlight.js/lib/languages/python";
import rust from "highlight.js/lib/languages/rust";
import sql from "highlight.js/lib/languages/sql";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import yaml from "highlight.js/lib/languages/yaml";
import { toast } from "sonner";
import { MediaPickerDialog } from "../components/MediaPicker";
import { errorMessage } from "../components/ui";
import { adminApi } from "../lib/adminApi";
import type { Media } from "../lib/types";
import { validateUpload } from "../lib/upload";
import { HighlightClass, TextAlignClass, TextColorClass, isSafeHref } from "./extensions";
import { LinkDialog } from "./LinkDialog";
import { Toolbar } from "./Toolbar";

// Solo los lenguajes del selector de la barra (el paquete `common` pesa cientos de KB).
const lowlight = createLowlight({ bash, css, go, java, javascript, json, plaintext, python, rust, sql, typescript, xml, yaml });

interface Props {
  /** Documento TipTap guardado (JSON). Si está vacío se usa `initialHtml` (posts antiguos). */
  initialJson: Record<string, unknown> | null;
  initialHtml: string;
  onChange: (json: JSONContent, html: string) => void;
  ariaLabel?: string;
}

const altFrom = (m: Media) => m.alt_text || m.original_name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ");

export default function RichEditor({ initialJson, initialHtml, onChange, ariaLabel = "Contenido del post" }: Props) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [uploading, setUploading] = useState(0);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // Solo se usa el JSON si es un documento con contenido: el backend pone por defecto un doc
  // vacío y los posts creados con solo HTML (API, seed, editor antiguo) se cargarían en blanco.
  const doc = initialJson as JSONContent | null;
  const hasJson = !!doc && doc.type === "doc" && Array.isArray(doc.content) && doc.content.length > 0;

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3, 4] },
        codeBlock: false, // se usa la versión con resaltado (lowlight)
        link: {
          openOnClick: false,
          autolink: true,
          defaultProtocol: "https",
          isAllowedUri: (url) => isSafeHref(url),
          HTMLAttributes: { target: "_blank", rel: "noopener noreferrer" },
        },
      }),
      CodeBlockLowlight.configure({ lowlight, defaultLanguage: "plaintext" }),
      TaskList,
      TaskItem.configure({ nested: true }),
      TableKit.configure({ table: { resizable: false } }),
      Image.configure({ allowBase64: false }),
      TextAlignClass,
      TextColorClass,
      HighlightClass,
      CharacterCount,
      Placeholder.configure({ placeholder: "Escribe aquí… (usa la barra o atajos como Ctrl+B, Ctrl+Alt+2)" }),
    ],
    content: hasJson ? (initialJson as JSONContent) : initialHtml || "",
    editorProps: {
      attributes: { class: "prose editor-content", role: "textbox", "aria-multiline": "true", "aria-label": ariaLabel },
      // Pegar o soltar imágenes las sube a Media y las inserta.
      handlePaste: (_view, event) => uploadFromTransfer(event.clipboardData?.files),
      handleDrop: (_view, event, _slice, moved) => !moved && uploadFromTransfer((event as DragEvent).dataTransfer?.files),
      // Ctrl/Cmd + K dentro del editor abre el diálogo de enlace. ProseMirror marca el evento
      // con preventDefault y el buscador rápido del panel lo ignora.
      handleKeyDown: (_view, event) => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
          setLinkOpen(true);
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor }) => onChangeRef.current(editor.getJSON(), editor.getHTML()),
  });

  function insertMedia(m: Media) {
    // Imagen + párrafo vacío: el cursor queda debajo. Con setImage la selección se queda sobre
    // la imagen y lo siguiente que se insertara (p. ej. una tabla) la reemplazaría.
    editor
      ?.chain()
      .focus()
      .insertContent([
        { type: "image", attrs: { src: m.url, alt: altFrom(m), title: m.alt_text || null } },
        { type: "paragraph" },
      ])
      .run();
  }

  function uploadFromTransfer(files: FileList | undefined | null): boolean {
    const images = [...(files ?? [])].filter((f) => f.type.startsWith("image/"));
    if (!images.length) return false;
    (async () => {
      for (const f of images) {
        const err = validateUpload(f);
        if (err) {
          toast.error(err);
          continue;
        }
        setUploading((n) => n + 1);
        try {
          insertMedia(await adminApi.media.upload(f));
        } catch (e) {
          toast.error(`${f.name}: ${errorMessage(e)}`);
        } finally {
          setUploading((n) => n - 1);
        }
      }
    })();
    return true;
  }

  if (!editor) return null;

  return (
    <div className="editor">
      <Toolbar editor={editor} onImage={() => setPickerOpen(true)} onLink={() => setLinkOpen(true)} />
      <EditorContent editor={editor} />
      <div className="editor-status" aria-live="polite">
        <span>
          {editor.storage.characterCount.words()} palabras · {editor.storage.characterCount.characters()} caracteres
        </span>
        {uploading > 0 && <span>Subiendo {uploading} imagen(es)…</span>}
      </div>
      <MediaPickerDialog
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onPick={(m) => {
          setPickerOpen(false);
          insertMedia(m);
        }}
      />
      <LinkDialog editor={editor} open={linkOpen} onClose={() => setLinkOpen(false)} />
    </div>
  );
}
