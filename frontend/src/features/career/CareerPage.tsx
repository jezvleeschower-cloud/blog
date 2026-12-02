import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Seo } from "../../components/Seo";
import { Empty, ErrorState, Loading } from "../../components/States";
import { api } from "../../lib/api";
import { formatMonth } from "../../lib/format";
import type { CareerType } from "../../lib/types";

const TYPES: Record<CareerType, { label: string; icon: string }> = {
  work: { label: "Experiencia", icon: "💼" },
  education: { label: "Estudios", icon: "🎓" },
  certification: { label: "Certificaciones", icon: "📜" },
  achievement: { label: "Logros", icon: "🏆" },
};

export function CareerPage() {
  const [filter, setFilter] = useState<CareerType | "all">("all");
  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: ["career"],
    queryFn: ({ signal }) => api.career(signal),
  });
  const items = data?.filter((c) => filter === "all" || c.type === filter) ?? [];

  return (
    <>
      <Seo title="Carrera" description="Experiencia laboral, estudios, certificaciones y logros." />
      <section className="hero">
        <h1>Carrera</h1>
        <p className="lead">Experiencia, estudios, certificaciones y logros.</p>
      </section>

      <div className="filters" role="group" aria-label="Filtrar por tipo">
        {(["all", ...Object.keys(TYPES)] as (CareerType | "all")[]).map((t) => (
          <button
            key={t}
            className={`chip${filter === t ? " chip-active" : ""}`}
            aria-pressed={filter === t}
            onClick={() => setFilter(t)}
          >
            {t === "all" ? "Todo" : TYPES[t].label}
          </button>
        ))}
      </div>

      {isPending ? (
        <Loading label="Cargando trayectoria" />
      ) : isError ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : items.length === 0 ? (
        <Empty title="No hay hitos para mostrar" />
      ) : (
        <ol className="timeline">
          {items.map((c) => (
            <li key={c.id} id={c.id} className="timeline-item">
              <span className="timeline-dot" aria-hidden="true">
                {TYPES[c.type]?.icon ?? "•"}
              </span>
              <div className="card timeline-card">
                <p className="meta">
                  <time dateTime={c.start_date}>{formatMonth(c.start_date)}</time> –{" "}
                  {c.end_date ? <time dateTime={c.end_date}>{formatMonth(c.end_date)}</time> : "actualidad"}
                  <span aria-hidden="true"> · </span>
                  {TYPES[c.type]?.label ?? c.type}
                </p>
                <h2 className="card-title">{c.role}</h2>
                <p className="org">{c.organization}</p>
                {c.description && <p className="pre-line">{c.description}</p>}
              </div>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
