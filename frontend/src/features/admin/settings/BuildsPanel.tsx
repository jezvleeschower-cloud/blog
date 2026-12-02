import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { errorMessage } from "../components/ui";
import { adminApi } from "../lib/adminApi";
import type { Build } from "../lib/types";

const SECTIONS = [
  { ref: "about", label: "Sobre mí" },
  { ref: "projects", label: "Proyectos" },
  { ref: "career", label: "Carrera" },
];
const TERMINAL = new Set(["COMPLETED", "FAILED"]);
const STATUS: Record<string, string> = {
  PENDING: "En cola",
  GENERATING: "Generando",
  PROCESSING: "Generando",
  COMPLETED: "Completado",
  FAILED: "Falló",
};

const dt = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" });

/** Generación del sitio estático con `static-sites-generator` y su historial. */
export function BuildsPanel() {
  const qc = useQueryClient();
  const [postId, setPostId] = useState("");
  const health = useQuery({ queryKey: ["admin", "health"], queryFn: adminApi.metrics.health, staleTime: 30_000 });
  const posts = useQuery({
    queryKey: ["admin", "posts", { status: "published", page_size: 100 }],
    queryFn: ({ signal }) => adminApi.posts.list({ status: "published", page_size: 100, sort: "published_at" }, signal),
  });
  const builds = useQuery({
    queryKey: ["admin", "builds"],
    // El listado no consulta al generador; GET /builds/{id} sí actualiza el estado. Por eso las
    // compilaciones en curso se piden una a una y se mezclan con el listado.
    queryFn: async () => {
      const list = await adminApi.builds.list();
      const pending = list.filter((b) => !TERMINAL.has(b.status));
      if (!pending.length) return list;
      const fresh = await Promise.all(pending.map((b) => adminApi.builds.get(b.id).catch(() => b)));
      const byId = new Map(fresh.map((b) => [b.id, b]));
      return list.map((b) => byId.get(b.id) ?? b);
    },
    // Mientras haya compilaciones en curso se vuelve a consultar cada 2 s.
    refetchInterval: (q) => ((q.state.data ?? []).some((b) => !TERMINAL.has(b.status)) ? 2000 : false),
  });

  const create = useMutation({
    mutationFn: adminApi.builds.create,
    onSuccess: (b) => {
      toast.success(`Compilación de «${b.ref}» iniciada`);
      qc.invalidateQueries({ queryKey: ["admin", "builds"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const genUp = health.data?.generator;

  return (
    <div className="stack">
      <section className="card-panel">
        <h2 className="side-title">Estado de los servicios</h2>
        {health.isPending ? (
          <p className="muted">Comprobando…</p>
        ) : health.isError ? (
          <p className="form-error">{errorMessage(health.error)}</p>
        ) : (
          <ul className="health">
            <li>
              <span className={`status-dot ${health.data.generator ? "ok" : "bad"}`} aria-hidden="true" />
              Generador de sitios: <strong>{health.data.generator ? "en línea" : "sin conexión"}</strong>
            </li>
            <li>
              <span className={`status-dot ${health.data.metrics ? "ok" : "bad"}`} aria-hidden="true" />
              Servicio de métricas: <strong>{health.data.metrics ? "en línea" : "sin conexión"}</strong>
            </li>
          </ul>
        )}
        {health.data && !genUp && (
          <p className="muted small">
            Enciéndelo con <code>docker compose --profile integrations up -d generator</code>
          </p>
        )}
      </section>

      <section className="card-panel">
        <h2 className="side-title">Generar versión estática</h2>
        <p className="muted small">Envía el contenido publicado al generador (Astro). Solo se compilan publicaciones ya publicadas.</p>
        <div className="row-gap wrap">
          {SECTIONS.map((s) => (
            <button key={s.ref} className="btn" disabled={create.isPending || genUp === false} onClick={() => create.mutate({ kind: "section", ref: s.ref })}>
              Compilar {s.label}
            </button>
          ))}
        </div>
        <div className="row-gap wrap" style={{ marginTop: "0.75rem" }}>
          <select className="input grow" value={postId} onChange={(e) => setPostId(e.target.value)} aria-label="Publicación a compilar">
            <option value="">Elige una publicación…</option>
            {posts.data?.items.map((p) => (
              <option key={p.id} value={p.id}>{p.title}</option>
            ))}
          </select>
          <button className="btn btn-primary" disabled={!postId || create.isPending || genUp === false} onClick={() => create.mutate({ kind: "post", ref: postId })}>
            Compilar publicación
          </button>
        </div>
      </section>

      <section className="card-panel">
        <h2 className="side-title">Historial</h2>
        <div className="table-wrap">
          <table className="table table-compact">
            <thead>
              <tr>
                <th>Contenido</th>
                <th>Estado</th>
                <th>Motor</th>
                <th>Fecha</th>
              </tr>
            </thead>
            <tbody aria-live="polite">
              {builds.isPending ? (
                <tr><td colSpan={4} className="muted">Cargando…</td></tr>
              ) : builds.isError ? (
                <tr><td colSpan={4} className="form-error">{errorMessage(builds.error)}</td></tr>
              ) : builds.data.length === 0 ? (
                <tr><td colSpan={4} className="empty-cell">Todavía no se ha generado nada.</td></tr>
              ) : (
                builds.data.map((b: Build) => (
                  <tr key={b.id}>
                    <td>
                      <span className="muted">{b.kind === "post" ? "post" : "sección"}</span> {b.ref}
                      {b.error && <p className="field-error">{b.error}</p>}
                    </td>
                    <td><span className={`badge badge-build-${b.status.toLowerCase()}`}>{STATUS[b.status] ?? b.status}</span></td>
                    <td className="muted">{b.engine}</td>
                    <td className="muted nowrap">{dt.format(new Date(b.created_at))}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
