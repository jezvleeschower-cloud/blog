import { useEffect, useRef, useState, type ReactNode } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import { ALIGNMENTS, HIGHLIGHTS, TEXT_COLORS, type Alignment } from "./extensions";

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const mod = isMac ? "⌘" : "Ctrl";

const LANGS = ["plaintext", "python", "javascript", "typescript", "bash", "json", "sql", "css", "xml", "yaml", "go", "java", "rust"];

function Btn({
  label, shortcut, active, disabled, onClick, children,
}: { label: string; shortcut?: string; active?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      className={`tb-btn${active ? " is-active" : ""}`}
      aria-label={label}
      aria-pressed={active === undefined ? undefined : active}
      title={shortcut ? `${label} (${shortcut})` : label}
      disabled={disabled}
      // mousedown evita que el editor pierda la selección al pulsar el botón
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

const Sep = () => <span className="tb-sep" aria-hidden="true" />;

/** Menú desplegable simple (colores). Se cierra con Esc o al hacer clic fuera. */
function Dropdown({ label, icon, children }: { label: string; icon: ReactNode; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div className="tb-dropdown" ref={ref}>
      <button type="button" className="tb-btn" aria-label={label} title={label} aria-haspopup="true" aria-expanded={open}
        onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen((o) => !o)}>
        {icon}
        <span aria-hidden="true" className="tb-caret">▾</span>
      </button>
      {open && <div className="tb-menu" role="menu">{children(() => setOpen(false))}</div>}
    </div>
  );
}

/** Barra fija del editor. Los estados activos se leen con useEditorState (re-render mínimo). */
export function Toolbar({ editor, onImage, onLink }: { editor: Editor; onImage: () => void; onLink: () => void }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      strike: e.isActive("strike"),
      code: e.isActive("code"),
      link: e.isActive("link"),
      block: e.isActive("heading", { level: 1 }) ? "h1"
        : e.isActive("heading", { level: 2 }) ? "h2"
        : e.isActive("heading", { level: 3 }) ? "h3"
        : e.isActive("heading", { level: 4 }) ? "h4"
        : e.isActive("codeBlock") ? "code" : "p",
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      task: e.isActive("taskList"),
      quote: e.isActive("blockquote"),
      codeBlock: e.isActive("codeBlock"),
      lang: (e.getAttributes("codeBlock").language as string) || "plaintext",
      align: (ALIGNMENTS.find((a) => e.isActive({ textAlign: a })) ?? "left") as Alignment,
      color: e.getAttributes("textColor").color as string | undefined,
      table: e.isActive("table"),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });
  const c = () => editor.chain().focus();

  const setBlock = (v: string) => {
    if (v === "p") c().setParagraph().run();
    else if (v === "code") c().toggleCodeBlock().run();
    else c().setHeading({ level: Number(v.slice(1)) as 1 | 2 | 3 | 4 }).run();
  };

  return (
    <div className="toolbar-editor" role="toolbar" aria-label="Formato" aria-controls="editor">
      <div className="tb-group">
        <Btn label="Deshacer" shortcut={`${mod}+Z`} disabled={!s.canUndo} onClick={() => c().undo().run()}>↶</Btn>
        <Btn label="Rehacer" shortcut={`${mod}+Shift+Z`} disabled={!s.canRedo} onClick={() => c().redo().run()}>↷</Btn>
      </div>
      <Sep />
      <select
        className="tb-select"
        aria-label="Tipo de bloque"
        value={s.block}
        onChange={(e) => setBlock(e.target.value)}
      >
        <option value="p">Párrafo</option>
        <option value="h1">Título 1</option>
        <option value="h2">Título 2</option>
        <option value="h3">Título 3</option>
        <option value="h4">Título 4</option>
        <option value="code">Bloque de código</option>
      </select>
      <Sep />
      <div className="tb-group">
        <Btn label="Negrita" shortcut={`${mod}+B`} active={s.bold} onClick={() => c().toggleBold().run()}><b>B</b></Btn>
        <Btn label="Cursiva" shortcut={`${mod}+I`} active={s.italic} onClick={() => c().toggleItalic().run()}><i>I</i></Btn>
        <Btn label="Subrayado" shortcut={`${mod}+U`} active={s.underline} onClick={() => c().toggleUnderline().run()}><u>U</u></Btn>
        <Btn label="Tachado" shortcut={`${mod}+Shift+S`} active={s.strike} onClick={() => c().toggleStrike().run()}><s>S</s></Btn>
        <Btn label="Código en línea" shortcut={`${mod}+E`} active={s.code} onClick={() => c().toggleCode().run()}><code>{"<>"}</code></Btn>
      </div>
      <Dropdown label="Color de texto" icon={<span className="tb-color-a">A</span>}>
        {(close) => (
          <div className="swatches" aria-label="Color de texto">
            {TEXT_COLORS.map((col) => (
              <button key={col.name} type="button" role="menuitemradio" aria-checked={s.color === col.name}
                className={`swatch tc-swatch-${col.name}`} title={col.label} aria-label={col.label}
                onMouseDown={(e) => e.preventDefault()} onClick={() => { c().setTextColor(col.name).run(); close(); }} />
            ))}
            <button type="button" className="swatch-reset" onMouseDown={(e) => e.preventDefault()} onClick={() => { c().unsetTextColor().run(); close(); }}>
              Sin color
            </button>
          </div>
        )}
      </Dropdown>
      <Dropdown label="Resaltado" icon={<span className="tb-hl">ab</span>}>
        {(close) => (
          <div className="swatches" aria-label="Resaltado">
            {HIGHLIGHTS.map((h) => (
              <button key={h.name} type="button" role="menuitem" className={`swatch hl-swatch-${h.name}`} title={h.label} aria-label={`Resaltar ${h.label.toLowerCase()}`}
                onMouseDown={(e) => e.preventDefault()} onClick={() => { c().setHighlight({ color: h.name }).run(); close(); }} />
            ))}
            <button type="button" className="swatch-reset" onMouseDown={(e) => e.preventDefault()} onClick={() => { c().unsetHighlight().run(); close(); }}>
              Quitar
            </button>
          </div>
        )}
      </Dropdown>
      <Sep />
      <div className="tb-group">
        <Btn label="Lista con viñetas" shortcut={`${mod}+Shift+8`} active={s.bullet} onClick={() => c().toggleBulletList().run()}>•≡</Btn>
        <Btn label="Lista numerada" shortcut={`${mod}+Shift+7`} active={s.ordered} onClick={() => c().toggleOrderedList().run()}>1≡</Btn>
        <Btn label="Lista de tareas" shortcut={`${mod}+Shift+9`} active={s.task} onClick={() => c().toggleTaskList().run()}>☑</Btn>
      </div>
      <Sep />
      <div className="tb-group" role="group" aria-label="Alineación">
        {(
          [
            ["left", "Alinear a la izquierda", "L", "⇤"],
            ["center", "Centrar", "E", "≡"],
            ["right", "Alinear a la derecha", "R", "⇥"],
            ["justify", "Justificar", "J", "☰"],
          ] as const
        ).map(([a, label, key, icon]) => (
          <Btn key={a} label={label} shortcut={`${mod}+Shift+${key}`} active={s.align === a} onClick={() => c().setTextAlign(a).run()}>
            {icon}
          </Btn>
        ))}
      </div>
      <Sep />
      <div className="tb-group">
        <Btn label="Cita" shortcut={`${mod}+Shift+B`} active={s.quote} onClick={() => c().toggleBlockquote().run()}>❝</Btn>
        <Btn label="Bloque de código" shortcut={`${mod}+Alt+C`} active={s.codeBlock} onClick={() => c().toggleCodeBlock().run()}>{"{ }"}</Btn>
        <Btn label="Enlace" shortcut={`${mod}+K`} active={s.link} onClick={onLink}>🔗</Btn>
        <Btn label="Imagen" onClick={onImage}>🖼</Btn>
        <Btn label="Tabla" active={s.table} onClick={() => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>▦</Btn>
        <Btn label="Línea horizontal" onClick={() => c().setHorizontalRule().run()}>―</Btn>
        <Btn label="Quitar formato" onClick={() => c().unsetAllMarks().clearNodes().run()}>⌫</Btn>
      </div>

      {s.codeBlock && (
        <div className="tb-context">
          <label className="inline-field">
            Lenguaje
            <select className="tb-select" value={s.lang} onChange={(e) => c().updateAttributes("codeBlock", { language: e.target.value }).run()}>
              {LANGS.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          </label>
        </div>
      )}
      {s.table && (
        <div className="tb-context" role="group" aria-label="Tabla">
          <button type="button" className="btn btn-sm" onClick={() => c().addRowAfter().run()}>+ Fila</button>
          <button type="button" className="btn btn-sm" onClick={() => c().addColumnAfter().run()}>+ Columna</button>
          <button type="button" className="btn btn-sm" onClick={() => c().deleteRow().run()}>− Fila</button>
          <button type="button" className="btn btn-sm" onClick={() => c().deleteColumn().run()}>− Columna</button>
          <button type="button" className="btn btn-sm" onClick={() => c().toggleHeaderRow().run()}>Encabezado</button>
          <button type="button" className="btn btn-sm btn-danger" onClick={() => c().deleteTable().run()}>Eliminar tabla</button>
        </div>
      )}
    </div>
  );
}
