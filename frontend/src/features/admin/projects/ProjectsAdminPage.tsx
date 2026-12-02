import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useConfirm } from "../components/Confirm";
import { MediaPicker } from "../components/MediaPicker";
import { Modal } from "../components/Modal";
import { EmptyRow, Field, PageHeader, TableSkeleton, aria, errorMessage } from "../components/ui";
import { adminApi } from "../lib/adminApi";
import type { AdminProject, Media } from "../lib/types";

const url = z.string().trim().max(500).refine((s) => !s || /^https?:\/\/\S+$/i.test(s), "Debe empezar con http:// o https://");
const schema = z.object({
  title: z.string().trim().min(1, "El título es obligatorio").max(120),
  description: z.string().max(2000),
  technologies: z.string().max(1000),
  demo_url: url,
  repo_url: url,
  visible: z.boolean(),
  image: z.custom<Media | null>(),
});
type FormValues = z.infer<typeof schema>;

const toForm = (p?: AdminProject): FormValues => ({
  title: p?.title ?? "",
  description: p?.description ?? "",
  technologies: p?.technologies.join(", ") ?? "",
  demo_url: p?.demo_url ?? "",
  repo_url: p?.repo_url ?? "",
  visible: p?.visible ?? true,
  image: p?.image ?? null,
});

export function ProjectsAdminPage() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<AdminProject | "new" | null>(null);
  const list = useQuery({
    queryKey: ["admin", "projects"],
    queryFn: ({ signal }) => adminApi.projects.list({ page_size: 100 }, signal),
  });
  const items = list.data?.items ?? [];
  const invalidate = () => qc.invalidateQueries({ queryKey: ["admin", "projects"] });

  const reorder = useMutation({
    mutationFn: adminApi.projects.reorder,
    onSuccess: invalidate,
    onError: (e) => toast.error(errorMessage(e)),
  });
  const move = (i: number, dir: -1 | 1) => {
    const ids = items.map((p) => p.id);
    [ids[i], ids[i + dir]] = [ids[i + dir], ids[i]];
    reorder.mutate(ids);
  };
  const toggleVisible = async (p: AdminProject) => {
    try {
      await adminApi.projects.update(p.id, { visible: !p.visible });
      toast.success(p.visible ? "Proyecto oculto" : "Proyecto visible");
      invalidate();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const remove = async (p: AdminProject) => {
    if (!(await confirm({ title: "Eliminar proyecto", message: `¿Eliminar «${p.title}»?`, confirmLabel: "Eliminar", danger: true }))) return;
    try {
      await adminApi.projects.remove(p.id);
      toast.success("Proyecto eliminado");
      invalidate();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <>
      <PageHeader title="Proyectos" subtitle="El orden de la tabla es el orden en el sitio público." actions={<button className="btn btn-primary" onClick={() => setEditing("new")}>+ Nuevo proyecto</button>} />
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Orden</th>
              <th>Proyecto</th>
              <th>Tecnologías</th>
              <th>Visible</th>
              <th><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          {list.isPending ? (
            <TableSkeleton cols={5} />
          ) : list.isError ? (
            <EmptyRow cols={5}><span className="form-error">{errorMessage(list.error)}</span></EmptyRow>
          ) : items.length === 0 ? (
            <EmptyRow cols={5}>Aún no hay proyectos.</EmptyRow>
          ) : (
            <tbody>
              {items.map((p, i) => (
                <tr key={p.id}>
                  <td className="nowrap">
                    <button className="btn-icon btn-xs" disabled={i === 0 || reorder.isPending} onClick={() => move(i, -1)} aria-label={`Subir ${p.title}`}>↑</button>
                    <button className="btn-icon btn-xs" disabled={i === items.length - 1 || reorder.isPending} onClick={() => move(i, 1)} aria-label={`Bajar ${p.title}`}>↓</button>
                  </td>
                  <td>
                    <div className="row-with-thumb">
                      {p.image ? <img className="thumb" src={p.image.url} alt="" /> : <span className="thumb thumb-empty" aria-hidden="true" />}
                      <button className="link-btn row-title" onClick={() => setEditing(p)}>{p.title}</button>
                    </div>
                  </td>
                  <td className="muted">{p.technologies.join(", ") || "—"}</td>
                  <td>
                    <label className="switch">
                      <input type="checkbox" checked={p.visible} onChange={() => toggleVisible(p)} />
                      <span className="sr-only">Visible en el sitio: {p.title}</span>
                    </label>
                  </td>
                  <td className="nowrap row-end">
                    <button className="btn btn-sm" onClick={() => setEditing(p)}>Editar</button>
                    <button className="btn btn-sm btn-danger" onClick={() => remove(p)}>Eliminar</button>
                  </td>
                </tr>
              ))}
            </tbody>
          )}
        </table>
      </div>
      {editing && (
        <ProjectDialog project={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} onSaved={invalidate} />
      )}
    </>
  );
}

function ProjectDialog({ project, onClose, onSaved }: { project?: AdminProject; onClose: () => void; onSaved: () => void }) {
  const { register, handleSubmit, control, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: toForm(project),
  });
  const onSubmit = handleSubmit(async (v) => {
    const body = {
      title: v.title.trim(),
      description: v.description,
      technologies: [...new Set(v.technologies.split(",").map((t) => t.trim()).filter(Boolean))],
      demo_url: v.demo_url.trim() || null,
      repo_url: v.repo_url.trim() || null,
      visible: v.visible,
      image_media_id: v.image?.id ?? null,
    };
    try {
      if (project) await adminApi.projects.update(project.id, body);
      else await adminApi.projects.create(body);
      toast.success(project ? "Proyecto actualizado" : "Proyecto creado");
      onSaved();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  });

  return (
    <Modal
      open
      wide
      title={project ? "Editar proyecto" : "Nuevo proyecto"}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>Cancelar</button>
          <button type="submit" form="project-form" className="btn btn-primary" disabled={isSubmitting}>{isSubmitting ? "Guardando…" : "Guardar"}</button>
        </>
      }
    >
      <form id="project-form" onSubmit={onSubmit} noValidate className="form-grid">
        <Field id="p-title" label="Título" error={errors.title}>
          <input className="input" {...aria("p-title", errors.title)} {...register("title")} autoFocus />
        </Field>
        <Field id="p-tech" label="Tecnologías" hint="Separadas por comas: React, FastAPI, PostgreSQL" error={errors.technologies}>
          <input className="input" {...aria("p-tech", errors.technologies)} {...register("technologies")} />
        </Field>
        <Field id="p-desc" label="Descripción" error={errors.description} className="span-2">
          <textarea className="input" rows={4} maxLength={2000} {...aria("p-desc", errors.description)} {...register("description")} />
        </Field>
        <Field id="p-demo" label="Enlace a la demo" error={errors.demo_url}>
          <input className="input" type="url" placeholder="https://…" {...aria("p-demo", errors.demo_url)} {...register("demo_url")} />
        </Field>
        <Field id="p-repo" label="Repositorio" error={errors.repo_url}>
          <input className="input" type="url" placeholder="https://github.com/…" {...aria("p-repo", errors.repo_url)} {...register("repo_url")} />
        </Field>
        <div className="field">
          <span className="label">Imagen</span>
          <Controller control={control} name="image" render={({ field }) => <MediaPicker value={field.value} onChange={field.onChange} />} />
        </div>
        <label className="checkbox">
          <input type="checkbox" {...register("visible")} /> Visible en el sitio
        </label>
      </form>
    </Modal>
  );
}
