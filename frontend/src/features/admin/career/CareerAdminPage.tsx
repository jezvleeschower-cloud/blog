import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { formatMonth } from "../../../lib/format";
import { useConfirm } from "../components/Confirm";
import { Modal } from "../components/Modal";
import { EmptyRow, Field, PageHeader, Pager, TableSkeleton, aria, errorMessage } from "../components/ui";
import { adminApi } from "../lib/adminApi";
import type { AdminCareer, CareerType } from "../lib/types";

const TYPES: Record<CareerType, string> = {
  work: "Experiencia",
  education: "Estudios",
  certification: "Certificación",
  achievement: "Logro",
};

const schema = z
  .object({
    type: z.enum(["work", "education", "certification", "achievement"]),
    organization: z.string().trim().min(1, "Obligatorio").max(120),
    role: z.string().trim().min(1, "Obligatorio").max(120),
    start_date: z.string().min(1, "Elige la fecha de inicio"),
    end_date: z.string(),
    description: z.string().max(3000),
    visible: z.boolean(),
  })
  .refine((v) => !v.end_date || v.end_date >= v.start_date, { path: ["end_date"], message: "Debe ser posterior al inicio" });
type FormValues = z.infer<typeof schema>;

export function CareerAdminPage() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [type, setType] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<AdminCareer | "new" | null>(null);
  const list = useQuery({
    queryKey: ["admin", "career", { type, page }],
    queryFn: ({ signal }) => adminApi.career.list({ type, page, page_size: 20 }, signal),
  });
  const invalidate = () => qc.invalidateQueries({ queryKey: ["admin", "career"] });

  const remove = async (c: AdminCareer) => {
    if (!(await confirm({ title: "Eliminar hito", message: `¿Eliminar «${c.role} · ${c.organization}»?`, confirmLabel: "Eliminar", danger: true }))) return;
    try {
      await adminApi.career.remove(c.id);
      toast.success("Hito eliminado");
      invalidate();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <>
      <PageHeader title="Carrera" subtitle="Experiencia, estudios, certificaciones y logros de la línea de tiempo." actions={<button className="btn btn-primary" onClick={() => setEditing("new")}>+ Nuevo hito</button>} />
      <div className="filters-row">
        <select className="input" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} aria-label="Filtrar por tipo">
          <option value="">Todos los tipos</option>
          {Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Cargo / título</th>
              <th>Organización</th>
              <th>Tipo</th>
              <th>Periodo</th>
              <th>Visible</th>
              <th><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          {list.isPending ? (
            <TableSkeleton cols={6} />
          ) : list.isError ? (
            <EmptyRow cols={6}><span className="form-error">{errorMessage(list.error)}</span></EmptyRow>
          ) : list.data.items.length === 0 ? (
            <EmptyRow cols={6}>No hay hitos{type ? " de este tipo" : ""}.</EmptyRow>
          ) : (
            <tbody>
              {list.data.items.map((c) => (
                <tr key={c.id}>
                  <td><button className="link-btn row-title" onClick={() => setEditing(c)}>{c.role}</button></td>
                  <td>{c.organization}</td>
                  <td className="muted">{TYPES[c.type]}</td>
                  <td className="muted nowrap">{formatMonth(c.start_date)} – {c.end_date ? formatMonth(c.end_date) : "actualidad"}</td>
                  <td>{c.visible ? "Sí" : <span className="muted">No</span>}</td>
                  <td className="nowrap row-end">
                    <button className="btn btn-sm" onClick={() => setEditing(c)}>Editar</button>
                    <button className="btn btn-sm btn-danger" onClick={() => remove(c)}>Eliminar</button>
                  </td>
                </tr>
              ))}
            </tbody>
          )}
        </table>
      </div>
      {list.data && <Pager page={list.data.page} pages={list.data.pages} total={list.data.total} onChange={setPage} />}
      {editing && <CareerDialog entry={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} onSaved={invalidate} />}
    </>
  );
}

function CareerDialog({ entry, onClose, onSaved }: { entry?: AdminCareer; onClose: () => void; onSaved: () => void }) {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      type: entry?.type ?? "work",
      organization: entry?.organization ?? "",
      role: entry?.role ?? "",
      start_date: entry?.start_date ?? "",
      end_date: entry?.end_date ?? "",
      description: entry?.description ?? "",
      visible: entry?.visible ?? true,
    },
  });
  const onSubmit = handleSubmit(async (v) => {
    const body = { ...v, organization: v.organization.trim(), role: v.role.trim(), end_date: v.end_date || null };
    try {
      if (entry) await adminApi.career.update(entry.id, body);
      else await adminApi.career.create(body);
      toast.success(entry ? "Hito actualizado" : "Hito creado");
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
      title={entry ? "Editar hito" : "Nuevo hito"}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>Cancelar</button>
          <button type="submit" form="career-form" className="btn btn-primary" disabled={isSubmitting}>{isSubmitting ? "Guardando…" : "Guardar"}</button>
        </>
      }
    >
      <form id="career-form" onSubmit={onSubmit} noValidate className="form-grid">
        <Field id="c-type" label="Tipo">
          <select className="input" {...aria("c-type")} {...register("type")}>
            {Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <Field id="c-org" label="Empresa / institución" error={errors.organization}>
          <input className="input" {...aria("c-org", errors.organization)} {...register("organization")} />
        </Field>
        <Field id="c-role" label="Cargo / título" error={errors.role} className="span-2">
          <input className="input" {...aria("c-role", errors.role)} {...register("role")} autoFocus />
        </Field>
        <Field id="c-start" label="Inicio" error={errors.start_date}>
          <input type="date" className="input" {...aria("c-start", errors.start_date)} {...register("start_date")} />
        </Field>
        <Field id="c-end" label="Fin" error={errors.end_date} hint="Vacío = actualidad">
          <input type="date" className="input" {...aria("c-end", errors.end_date)} {...register("end_date")} />
        </Field>
        <Field id="c-desc" label="Descripción" error={errors.description} className="span-2">
          <textarea className="input" rows={4} maxLength={3000} {...aria("c-desc", errors.description)} {...register("description")} />
        </Field>
        <label className="checkbox">
          <input type="checkbox" {...register("visible")} /> Visible en el sitio
        </label>
      </form>
    </Modal>
  );
}
