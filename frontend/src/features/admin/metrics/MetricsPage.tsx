import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { PageHeader, errorMessage } from "../components/ui";
import { adminApi } from "../lib/adminApi";
import { BarList, LineChart, StatTile } from "./charts";
import { DateRange, bucketLabel, lastDays, type RangeValue } from "./DateRange";

const COMPLETENESS: Record<string, string> = {
  COMPLETA: "Datos completos",
  PARCIAL: "Sin eventos en el periodo",
  OBSOLETA: "El beacon dejó de enviar datos",
  ESTIMADA: "Datos estimados",
};

export function MetricsPage() {
  const [range, setRange] = useState<RangeValue>(() => lastDays(30));
  const q = useQuery({
    queryKey: ["admin", "metrics", range],
    queryFn: ({ signal }) => adminApi.metrics.overview(range, signal),
    placeholderData: keepPreviousData,
  });
  const d = q.data;
  const fmt = bucketLabel(range.granularity);

  return (
    <>
      <PageHeader
        title="Métricas"
        subtitle="Visitas reales del sitio público, registradas por el beacon en el servicio metrics-navigation (GraphQL)."
      />
      <DateRange value={range} onChange={setRange} />

      {q.isPending ? (
        <div className="stats" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="stat skeleton" style={{ height: 96 }} />
          ))}
        </div>
      ) : q.isError ? (
        <div className="panel-error" role="alert">
          <p>
            <strong>No se pudieron cargar las métricas.</strong> {errorMessage(q.error)}
          </p>
          <p className="muted">
            Comprueba que el servicio esté encendido: <code>docker compose --profile integrations up -d metrics mongo</code>
          </p>
          <button className="btn" onClick={() => q.refetch()}>
            Reintentar
          </button>
        </div>
      ) : (
        <div style={{ opacity: q.isPlaceholderData ? 0.6 : 1 }} aria-busy={q.isFetching}>
          <div className="stats">
            <StatTile label="Vistas de página" value={d!.totals.pageviews} />
            <StatTile label="Sesiones" value={d!.totals.sessions} />
            <StatTile label="Visitantes únicos" value={d!.totals.unique_visitors} hint="estimados (id diario anónimo)" />
          </div>
          <p className="muted small">
            {COMPLETENESS[d!.completeness] ?? d!.completeness}
            {d!.data_until && ` · último evento: ${new Date(d!.data_until + (d!.data_until.endsWith("Z") ? "" : "Z")).toLocaleString("es-MX")}`}
          </p>

          <section className="card-panel viz-root">
            <LineChart
              title={range.granularity === "hour" ? "Visitas por hora" : "Visitas por día"}
              labels={d!.series.map((p) => p.bucket)}
              formatLabel={fmt}
              series={[
                { key: "pv", label: "Vistas", color: "var(--series-1)", values: d!.series.map((p) => p.pageviews) },
                { key: "ss", label: "Sesiones", color: "var(--series-2)", values: d!.series.map((p) => p.sessions) },
              ]}
            />
          </section>

          <div className="grid-2">
            <section className="card-panel viz-root">
              <BarList
                title="Publicaciones más vistas"
                rows={d!.top_posts.map((p) => ({ key: p.post_id, value: p.views }))}
                empty="Ninguna publicación tuvo visitas en este periodo"
                renderLabel={(id) => {
                  const p = d!.top_posts.find((x) => x.post_id === id)!;
                  return <Link to={`/panel/posts/${p.post_id}`}>{p.title}</Link>;
                }}
              />
            </section>
            <section className="card-panel viz-root">
              <BarList title="Páginas más visitadas" rows={d!.top_pages.map((r) => ({ key: r.key, value: r.views }))} renderLabel={(k) => <code>{k}</code>} />
            </section>
            <section className="card-panel viz-root">
              <BarList title="Origen del tráfico" rows={d!.referrers.map((r) => ({ key: r.key, value: r.views }))} />
            </section>
            <section className="card-panel">
              <h2 className="chart-title">Sobre estos datos</h2>
              <ul className="notes">
                <li>Las fechas se cuentan en la zona horaria del sitio (Ciudad de México).</li>
                <li>No se registran visitas con <em>Do Not Track</em> o <em>Global Privacy Control</em> activos.</li>
                <li>
                  El servicio de métricas no ofrece dispositivos ni tiempo de lectura por página en su consulta de tráfico,
                  por eso no aparecen aquí.
                </li>
              </ul>
            </section>
          </div>
        </div>
      )}
    </>
  );
}
