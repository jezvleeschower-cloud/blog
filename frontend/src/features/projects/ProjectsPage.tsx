import { useQuery } from "@tanstack/react-query";
import { Seo } from "../../components/Seo";
import { Empty, ErrorState, Loading, Skeleton } from "../../components/States";
import { api } from "../../lib/api";

const isHttp = (u: string | null): u is string => !!u && /^https?:\/\//i.test(u);

export function ProjectsPage() {
  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: ["projects"],
    queryFn: ({ signal }) => api.projects(signal),
  });

  return (
    <>
      <Seo title="Proyectos" description="Proyectos de software en los que he trabajado." />
      <section className="hero">
        <h1>Proyectos</h1>
        <p className="lead">Cosas que he construido.</p>
      </section>
      {isPending ? (
        <Loading label="Cargando proyectos">
          <div className="grid">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} card />
            ))}
          </div>
        </Loading>
      ) : isError ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : data.length === 0 ? (
        <Empty title="Todavía no hay proyectos publicados" />
      ) : (
        <div className="grid">
          {data.map((p) => (
            <article key={p.id} id={p.id} className="card project-card">
              {p.image && (
                <div className="card-media">
                  <img src={p.image.url} alt={p.image.alt_text || ""} loading="lazy" decoding="async" />
                </div>
              )}
              <div className="card-body">
                <h2 className="card-title">{p.title}</h2>
                {p.description && <p>{p.description}</p>}
                {p.technologies.length > 0 && (
                  <ul className="tech" aria-label="Tecnologías">
                    {p.technologies.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                )}
                <div className="card-actions">
                  {isHttp(p.demo_url) && (
                    <a className="btn btn-primary" href={p.demo_url} target="_blank" rel="noopener noreferrer">
                      Ver demo <span className="sr-only">de {p.title}</span>
                    </a>
                  )}
                  {isHttp(p.repo_url) && (
                    <a className="btn" href={p.repo_url} target="_blank" rel="noopener noreferrer">
                      Repositorio <span className="sr-only">de {p.title}</span>
                    </a>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
