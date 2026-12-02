// Piezas pequeñas y reutilizables del panel.
import type { ReactNode } from "react";
import type { FieldError } from "react-hook-form";
import { ApiError } from "../../../lib/api";
import type { PostStatus } from "../lib/types";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="page-header">
      <title>{`${title} · Panel`}</title>
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}

/** Campo de formulario: etiqueta asociada, ayuda y error accesibles (aria-describedby). */
export function Field({
  id, label, error, hint, children, className,
}: { id: string; label: string; error?: FieldError | string; hint?: ReactNode; children: ReactNode; className?: string }) {
  const msg = typeof error === "string" ? error : error?.message;
  return (
    <div className={`field${className ? ` ${className}` : ""}`}>
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && !msg && <p className="field-hint" id={`${id}-hint`}>{hint}</p>}
      {msg && (
        <p className="field-error" id={`${id}-err`} role="alert">
          {msg}
        </p>
      )}
    </div>
  );
}

export const aria = (id: string, error?: unknown) => ({
  id,
  "aria-invalid": !!error,
  "aria-describedby": error ? `${id}-err` : `${id}-hint`,
});

const STATUS: Record<PostStatus, string> = { draft: "Borrador", published: "Publicado", scheduled: "Programado" };

export function StatusBadge({ status }: { status: PostStatus }) {
  return <span className={`badge badge-${status}`}>{STATUS[status] ?? status}</span>;
}

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  return "Ocurrió un error inesperado.";
}

export function TableSkeleton({ rows = 5, cols = 4 }: { rows?: number; cols?: number }) {
  return (
    <tbody aria-hidden="true">
      {Array.from({ length: rows }, (_, r) => (
        <tr key={r}>
          {Array.from({ length: cols }, (_, c) => (
            <td key={c}>
              <div className="skeleton skeleton-line" />
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  );
}

export function EmptyRow({ cols, children }: { cols: number; children: ReactNode }) {
  return (
    <tbody>
      <tr>
        <td colSpan={cols} className="empty-cell">
          {children}
        </td>
      </tr>
    </tbody>
  );
}

/** Encabezado ordenable: anuncia el orden actual a lectores de pantalla (aria-sort). */
export function SortHeader({
  label, field, sort, order, onSort,
}: { label: string; field: string; sort: string; order: "asc" | "desc"; onSort: (f: string) => void }) {
  const active = sort === field;
  return (
    <th aria-sort={active ? (order === "asc" ? "ascending" : "descending") : "none"}>
      <button type="button" className="th-sort" onClick={() => onSort(field)}>
        {label}
        <span aria-hidden="true">{active ? (order === "asc" ? " ↑" : " ↓") : " ↕"}</span>
      </button>
    </th>
  );
}

export function Pager({ page, pages, total, onChange }: { page: number; pages: number; total: number; onChange: (p: number) => void }) {
  return (
    <div className="pager">
      <span className="muted">{total} en total</span>
      {pages > 1 && (
        <div className="pager-btns">
          <button className="btn btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
            ← Anterior
          </button>
          <span>
            {page} / {pages}
          </span>
          <button className="btn btn-sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
            Siguiente →
          </button>
        </div>
      )}
    </div>
  );
}
