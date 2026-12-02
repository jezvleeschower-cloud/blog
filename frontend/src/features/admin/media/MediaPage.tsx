import { useRef, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useDebounce } from "../../../hooks/useDebounce";
import { formatDate } from "../../../lib/format";
import { useConfirm } from "../components/Confirm";
import { Modal } from "../components/Modal";
import { PageHeader, Pager, errorMessage } from "../components/ui";
import { adminApi } from "../lib/adminApi";
import type { Media } from "../lib/types";
import { ALLOWED_TYPES, formatBytes, validateUpload } from "../lib/upload";

export function MediaPage() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [q, setQ] = useState("");
  const dq = useDebounce(q.trim(), 300);
  const [page, setPage] = useState(1);
  const [uploading, setUploading] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [detail, setDetail] = useState<Media | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useQuery({
    queryKey: ["admin", "media", { q: dq, page, page_size: 24 }],
    queryFn: ({ signal }) => adminApi.media.list({ q: dq, page, page_size: 24 }, signal),
    placeholderData: keepPreviousData,
  });
  const invalidate = () => qc.invalidateQueries({ queryKey: ["admin", "media"] });

  /** Sube varios archivos; los inválidos se rechazan antes de enviarlos. */
  async function upload(files: FileList | File[]) {
    const all = [...files];
    const valid = all.filter((f) => {
      const err = validateUpload(f);
      if (err) toast.error(err);
      return !err;
    });
    if (!valid.length) return;
    setUploading(valid.length);
    const res = await Promise.allSettled(valid.map((f) => adminApi.media.upload(f)));
    setUploading(0);
    const ok = res.filter((r) => r.status === "fulfilled").length;
    res.forEach((r, i) => r.status === "rejected" && toast.error(`${valid[i].name}: ${errorMessage(r.reason)}`));
    if (ok) toast.success(`${ok} ${ok === 1 ? "archivo subido" : "archivos subidos"}`);
    invalidate();
  }

  async function remove(m: Media) {
    const ok = await confirm({
      title: "Eliminar archivo",
      message: `¿Eliminar «${m.original_name}»? Si se usa como portada o imagen, dejará de mostrarse.`,
      confirmLabel: "Eliminar",
      danger: true,
    });
    if (!ok) return;
    try {
      await adminApi.media.remove(m.id);
      toast.success("Archivo eliminado");
      setDetail(null);
      invalidate();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  return (
    <>
      <PageHeader
        title="Media"
        subtitle="PNG, JPEG, GIF o WebP de hasta 5 MB."
        actions={
          <button className="btn btn-primary" onClick={() => input.current?.click()} disabled={uploading > 0}>
            {uploading ? `Subiendo ${uploading}…` : "Subir archivos"}
          </button>
        }
      />
      <input ref={input} type="file" multiple accept={ALLOWED_TYPES.join(",")} hidden onChange={(e) => { if (e.target.files) upload(e.target.files); e.target.value = ""; }} />
      <div
        className={`dropzone${dragOver ? " is-over" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => { e.preventDefault(); setDragOver(false); upload(e.dataTransfer.files); }}
      >
        Arrastra imágenes aquí o usa «Subir archivos»
      </div>
      <div className="filters-row">
        <input className="input grow" type="search" placeholder="Buscar por nombre o texto alternativo…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Buscar archivos" />
      </div>

      {list.isPending ? (
        <ul className="media-grid">{Array.from({ length: 8 }, (_, i) => <li key={i} className="skeleton media-skel" />)}</ul>
      ) : list.isError ? (
        <p className="form-error">{errorMessage(list.error)}</p>
      ) : list.data.items.length === 0 ? (
        <p className="empty-cell">{dq ? "Ningún archivo coincide." : "Aún no hay archivos."}</p>
      ) : (
        <ul className="media-grid media-grid-lg">
          {list.data.items.map((m) => (
            <li key={m.id}>
              <button className="media-tile" onClick={() => setDetail(m)} aria-label={`Ver ${m.original_name}`}>
                <img src={m.url} alt={m.alt_text || ""} loading="lazy" />
              </button>
              <p className="media-name" title={m.original_name}>{m.original_name}</p>
              <p className="muted small">{formatBytes(m.size_bytes)}{!m.alt_text && " · sin texto alt"}</p>
            </li>
          ))}
        </ul>
      )}
      {list.data && <Pager page={list.data.page} pages={list.data.pages} total={list.data.total} onChange={setPage} />}
      {detail && <MediaDetail media={detail} onClose={() => setDetail(null)} onRemove={() => remove(detail)} onSaved={invalidate} />}
    </>
  );
}

function MediaDetail({ media, onClose, onRemove, onSaved }: { media: Media; onClose: () => void; onRemove: () => void; onSaved: () => void }) {
  const [alt, setAlt] = useState(media.alt_text);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      await adminApi.media.update(media.id, alt.trim());
      toast.success("Texto alternativo guardado");
      onSaved();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };
  const copy = () => navigator.clipboard?.writeText(new URL(media.url, location.origin).href).then(() => toast.success("URL copiada"));
  return (
    <Modal
      open
      wide
      title={media.original_name}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-danger" onClick={onRemove}>Eliminar</button>
          <span className="grow" />
          <button className="btn" onClick={onClose}>Cerrar</button>
          <button className="btn btn-primary" onClick={save} disabled={saving || alt === media.alt_text}>Guardar</button>
        </>
      }
    >
      <div className="media-detail">
        <img src={media.url} alt={media.alt_text || ""} />
        <div>
          <dl className="kv">
            <dt>Tipo</dt><dd>{media.mime}</dd>
            <dt>Tamaño</dt><dd>{formatBytes(media.size_bytes)}</dd>
            <dt>Subido</dt><dd>{formatDate(media.created_at)}</dd>
            <dt>URL</dt><dd><code>{media.url}</code> <button className="link-btn" onClick={copy}>Copiar</button></dd>
          </dl>
          <div className="field">
            <label htmlFor="m-alt">Texto alternativo</label>
            <textarea id="m-alt" className="input" rows={3} maxLength={300} value={alt} onChange={(e) => setAlt(e.target.value)} aria-describedby="m-alt-hint" />
            <p id="m-alt-hint" className="field-hint">Describe la imagen para lectores de pantalla y buscadores.</p>
          </div>
        </div>
      </div>
    </Modal>
  );
}
