import type { ReactNode } from "react";
import { ApiError } from "../lib/api";

/** Bloques de "esqueleto" mientras carga: evitan saltos de diseño. */
export function Skeleton({ lines = 3, card = false }: { lines?: number; card?: boolean }) {
  return (
    <div className={card ? "skeleton-card" : undefined} aria-hidden="true">
      {card && <div className="skeleton skeleton-img" />}
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="skeleton skeleton-line" style={{ width: `${90 - i * 15}%` }} />
      ))}
    </div>
  );
}

export function Loading({ label = "Cargando…", children }: { label?: string; children?: ReactNode }) {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      {children ?? <Skeleton />}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const msg =
    error instanceof ApiError ? error.message : "Algo salió mal. Inténtalo de nuevo en un momento.";
  return (
    <div className="state state-error" role="alert">
      <p className="state-title">No se pudo cargar</p>
      <p>{msg}</p>
      {onRetry && (
        <button className="btn" onClick={onRetry}>
          Reintentar
        </button>
      )}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="state">
      <p className="state-title">{title}</p>
      {children}
    </div>
  );
}
