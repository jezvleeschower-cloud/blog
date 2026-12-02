import { useQuery } from "@tanstack/react-query";
import { errorMessage } from "../components/ui";
import { adminApi } from "../lib/adminApi";
import { lastDays } from "../metrics/DateRange";

const nf = new Intl.NumberFormat("es-MX");

/** Tráfico de la ruta pública del post en los últimos 30 días (GraphQL vía backend). */
export function PostMetricsPanel({ postId }: { postId: string }) {
  const range = lastDays(30);
  const q = useQuery({
    queryKey: ["admin", "post-metrics", postId, range],
    queryFn: ({ signal }) => adminApi.metrics.post(postId, range, signal),
    retry: false,
  });
  return (
    <section className="card-panel">
      <h2 className="side-title">Visitas (30 días)</h2>
      {q.isPending ? (
        <p className="muted">Cargando…</p>
      ) : q.isError ? (
        <p className="muted small">No disponible: {errorMessage(q.error)}</p>
      ) : (
        <dl className="mini-stats">
          <div>
            <dt>Vistas</dt>
            <dd>{nf.format(q.data.totals.pageviews)}</dd>
          </div>
          <div>
            <dt>Sesiones</dt>
            <dd>{nf.format(q.data.totals.sessions)}</dd>
          </div>
          <div>
            <dt>Visitantes</dt>
            <dd>{nf.format(q.data.totals.unique_visitors)}</dd>
          </div>
        </dl>
      )}
    </section>
  );
}
