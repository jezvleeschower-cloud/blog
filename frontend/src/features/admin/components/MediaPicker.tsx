import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useDebounce } from "../../../hooks/useDebounce";
import { adminApi } from "../lib/adminApi";
import { validateUpload } from "../lib/upload";
import type { Media } from "../lib/types";
import { Modal } from "./Modal";
import { errorMessage } from "./ui";

/** Selector de imagen integrado con Media: elegir una existente o subir una nueva. */
export function MediaPicker({
  value, onChange, label = "Imagen",
}: { value: Media | null; onChange: (m: Media | null) => void; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="media-picker">
      {value ? (
        <figure className="media-picked">
          <img src={value.url} alt={value.alt_text || ""} />
          <figcaption>{value.original_name}</figcaption>
        </figure>
      ) : (
        <div className="media-empty">Sin {label.toLowerCase()}</div>
      )}
      <div className="row-gap">
        <button type="button" className="btn btn-sm" onClick={() => setOpen(true)}>
          {value ? "Cambiar" : "Elegir"} {label.toLowerCase()}
        </button>
        {value && (
          <button type="button" className="btn btn-sm" onClick={() => onChange(null)}>
            Quitar
          </button>
        )}
      </div>
      <MediaPickerDialog
        open={open}
        onClose={() => setOpen(false)}
        onPick={(m) => {
          onChange(m);
          setOpen(false);
        }}
      />
    </div>
  );
}

export function MediaPickerDialog({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (m: Media) => void }) {
  const [q, setQ] = useState("");
  const dq = useDebounce(q.trim(), 300);
  const qc = useQueryClient();
  const list = useQuery({
    queryKey: ["admin", "media", { q: dq, page: 1, page_size: 48 }],
    queryFn: ({ signal }) => adminApi.media.list({ q: dq, page: 1, page_size: 48 }, signal),
    enabled: open,
  });
  const upload = useMutation({
    mutationFn: adminApi.media.upload,
    onSuccess: (m) => {
      qc.invalidateQueries({ queryKey: ["admin", "media"] });
      toast.success("Imagen subida");
      onPick(m);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <Modal open={open} title="Elegir imagen" onClose={onClose} wide>
      <div className="toolbar">
        <input className="input" type="search" placeholder="Buscar por nombre…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar imágenes"
          // Este diálogo puede estar dentro del formulario del post: Enter no debe enviarlo.
          onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} />
        <label className="btn btn-primary">
          {upload.isPending ? "Subiendo…" : "Subir imagen"}
          <input
            type="file"
            accept="image/png,image/jpeg,image/gif,image/webp"
            hidden
            disabled={upload.isPending}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              const err = validateUpload(f);
              if (err) toast.error(err);
              else upload.mutate(f);
            }}
          />
        </label>
      </div>
      {list.isPending ? (
        <p className="muted">Cargando…</p>
      ) : list.isError ? (
        <p className="form-error">{errorMessage(list.error)}</p>
      ) : list.data.items.length === 0 ? (
        <p className="muted">No hay imágenes. Sube la primera.</p>
      ) : (
        <ul className="media-grid">
          {list.data.items.map((m) => (
            <li key={m.id}>
              <button type="button" className="media-tile" onClick={() => onPick(m)} title={m.original_name}>
                <img src={m.url} alt={m.alt_text || m.original_name} loading="lazy" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
