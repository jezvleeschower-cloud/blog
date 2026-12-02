import { useEffect, useState } from "react";
import type { Editor } from "@tiptap/react";
import { Modal } from "../components/Modal";
import { isSafeHref } from "./extensions";

/** Insertar o editar un enlace. Solo acepta http(s), mailto y rutas internas. */
export function LinkDialog({ editor, open, onClose }: { editor: Editor; open: boolean; onClose: () => void }) {
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const hasSelection = !editor.state.selection.empty;
  const editing = editor.isActive("link");

  useEffect(() => {
    if (!open) return;
    setUrl((editor.getAttributes("link").href as string) ?? "");
    setText("");
    setError(null);
  }, [open, editor]);

  const apply = () => {
    let href = url.trim();
    if (!href) return setError("Escribe una dirección");
    if (/^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(href)) href = `https://${href}`; // "github.com/yo" → https://
    if (!isSafeHref(href)) return setError("Usa una dirección http(s)://, mailto: o una ruta que empiece con /");
    const chain = editor.chain().focus().extendMarkRange("link");
    if (!hasSelection && !editing) {
      const label = text.trim() || href;
      chain.insertContent({ type: "text", text: label, marks: [{ type: "link", attrs: { href } }] }).run();
    } else {
      chain.setLink({ href }).run();
    }
    onClose();
  };

  const remove = () => {
    editor.chain().focus().extendMarkRange("link").unsetLink().run();
    onClose();
  };

  return (
    <Modal
      open={open}
      title={editing ? "Editar enlace" : "Insertar enlace"}
      onClose={onClose}
      footer={
        <>
          {editing && (
            <button type="button" className="btn btn-danger-outline" onClick={remove}>
              Quitar enlace
            </button>
          )}
          <span className="grow" />
          <button type="button" className="btn" onClick={onClose}>Cancelar</button>
          <button type="button" className="btn btn-primary" onClick={apply}>Aplicar</button>
        </>
      }
    >
      {/* Sin <form>: este diálogo vive dentro del formulario del post y un form anidado es HTML
          inválido. Enter se maneja aquí y se cancela para que no envíe el formulario del post. */}
      <div
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            apply();
          }
        }}
      >
        <div className="field">
          <label htmlFor="link-url">Dirección</label>
          <input id="link-url" className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" aria-invalid={!!error} aria-describedby="link-err" />
          {error && <p id="link-err" className="field-error" role="alert">{error}</p>}
        </div>
        {!hasSelection && !editing && (
          <div className="field">
            <label htmlFor="link-text">Texto del enlace</label>
            <input id="link-text" className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Vacío = la dirección" />
          </div>
        )}
      </div>
    </Modal>
  );
}
