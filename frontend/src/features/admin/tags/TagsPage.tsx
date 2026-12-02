import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { toast } from "sonner";
import { useDebounce } from "../../../hooks/useDebounce";
import { useConfirm } from "../components/Confirm";
import { Modal } from "../components/Modal";
import { EmptyRow, Field, PageHeader, Pager, TableSkeleton, aria, errorMessage } from "../components/ui";
import { adminApi } from "../lib/adminApi";
import type { TagWithCount } from "../lib/types";

const schema = z.object({
  name: z.string().trim().min(1, "Escribe un nombre").max(60),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color no válido"),
});
type FormValues = z.infer<typeof schema>;

export function TagsPage() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [q, setQ] = useState("");
  const dq = useDebounce(q.trim(), 300);
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<TagWithCount | "new" | null>(null);
  const list = useQuery({
    queryKey: ["admin", "tags", { q: dq, page }],
    queryFn: ({ signal }) => adminApi.tags.list({ q: dq, page, page_size: 20 }, signal),
    placeholderData: keepPreviousData,
  });
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["admin", "tags"] });
    qc.invalidateQueries({ queryKey: ["admin", "posts"] });
  };

  const remove = async (t: TagWithCount) => {
    const used = t.posts_count ? ` Se quitará de ${t.posts_count} ${t.posts_count === 1 ? "post" : "posts"}.` : "";
    if (!(await confirm({ title: "Eliminar etiqueta", message: `¿Eliminar «${t.name}»?${used}`, confirmLabel: "Eliminar", danger: true }))) return;
    try {
      await adminApi.tags.remove(t.id);
      toast.success("Etiqueta eliminada");
      invalidate();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <>
      <PageHeader title="Etiquetas" actions={<button className="btn btn-primary" onClick={() => setEditing("new")}>+ Nueva etiqueta</button>} />
      <div className="filters-row">
        <input className="input grow" type="search" placeholder="Buscar etiquetas…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Buscar etiquetas" />
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Etiqueta</th>
              <th>Slug</th>
              <th className="num">Posts</th>
              <th><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          {list.isPending ? (
            <TableSkeleton cols={4} />
          ) : list.isError ? (
            <EmptyRow cols={4}><span className="form-error">{errorMessage(list.error)}</span></EmptyRow>
          ) : list.data.items.length === 0 ? (
            <EmptyRow cols={4}>{dq ? "Ninguna etiqueta coincide." : "Aún no hay etiquetas."}</EmptyRow>
          ) : (
            <tbody>
              {list.data.items.map((t) => (
                <tr key={t.id}>
                  <td>
                    <span className="color-dot" style={{ background: t.color }} aria-hidden="true" />
                    <button className="link-btn row-title" onClick={() => setEditing(t)}>{t.name}</button>
                  </td>
                  <td className="muted"><code>{t.slug}</code></td>
                  <td className="num">
                    {t.posts_count ? <Link to={`/panel/posts?tag=${encodeURIComponent(t.slug)}`}>{t.posts_count}</Link> : 0}
                  </td>
                  <td className="nowrap row-end">
                    <button className="btn btn-sm" onClick={() => setEditing(t)}>Editar</button>
                    <button className="btn btn-sm btn-danger" onClick={() => remove(t)}>Eliminar</button>
                  </td>
                </tr>
              ))}
            </tbody>
          )}
        </table>
      </div>
      {list.data && <Pager page={list.data.page} pages={list.data.pages} total={list.data.total} onChange={setPage} />}
      {editing && <TagDialog tag={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} onSaved={invalidate} />}
    </>
  );
}

function TagDialog({ tag, onClose, onSaved }: { tag?: TagWithCount; onClose: () => void; onSaved: () => void }) {
  const { register, handleSubmit, setError, watch, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: tag?.name ?? "", color: tag?.color ?? "#0f766e" },
  });
  const onSubmit = handleSubmit(async (v) => {
    try {
      if (tag) await adminApi.tags.update(tag.id, v);
      else await adminApi.tags.create(v);
      toast.success(tag ? "Etiqueta actualizada" : "Etiqueta creada");
      onSaved();
      onClose();
    } catch (e) {
      if ((e as { status?: number }).status === 409) setError("name", { message: "Ya existe una etiqueta con ese nombre" });
      else toast.error(errorMessage(e));
    }
  });
  return (
    <Modal
      open
      title={tag ? "Editar etiqueta" : "Nueva etiqueta"}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>Cancelar</button>
          <button type="submit" form="tag-form" className="btn btn-primary" disabled={isSubmitting}>Guardar</button>
        </>
      }
    >
      <form id="tag-form" onSubmit={onSubmit} noValidate>
        <Field id="t-name" label="Nombre" error={errors.name}>
          <input className="input" {...aria("t-name", errors.name)} {...register("name")} autoFocus />
        </Field>
        <Field id="t-color" label="Color" error={errors.color}>
          <div className="row-gap">
            <input type="color" className="color-input" {...aria("t-color", errors.color)} {...register("color")} />
            <span className="tag" style={{ ["--tag-color" as string]: watch("color") }}>#{watch("name") || "vista previa"}</span>
          </div>
        </Field>
      </form>
    </Modal>
  );
}
