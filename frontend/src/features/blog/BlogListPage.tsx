import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { Pagination } from "../../components/Pagination";
import { Seo } from "../../components/Seo";
import { Empty, ErrorState, Loading, Skeleton } from "../../components/States";
import { useDebounce } from "../../hooks/useDebounce";
import { api } from "../../lib/api";
import { useSite } from "../site/useSite";
import { PostCard } from "./PostCard";

export function BlogListPage() {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get("page")) || 1);
  const tag = params.get("tag") ?? "";
  const q = params.get("q") ?? "";
  const [input, setInput] = useState(q);
  const debounced = useDebounce(input.trim(), 350);
  const { data: site } = useSite();

  // La búsqueda vive en la URL (se puede compartir); se actualiza al dejar de escribir.
  useEffect(() => {
    if (debounced === q) return;
    setParams((p) => {
      debounced ? p.set("q", debounced) : p.delete("q");
      p.delete("page");
      return p;
    }, { replace: true });
  }, [debounced, q, setParams]);

  const { data, isPending, isError, error, refetch, isPlaceholderData } = useQuery({
    queryKey: ["posts", { page, q, tag }],
    queryFn: ({ signal }) => api.posts({ page, q, tag }, signal),
    placeholderData: keepPreviousData,
  });

  const go = (n: number) => {
    setParams((p) => {
      p.set("page", String(n));
      return p;
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const clearTag = () =>
    setParams((p) => {
      p.delete("tag");
      p.delete("page");
      return p;
    });

  return (
    <>
      <Seo title={tag ? `#${tag}` : undefined} />
      <section className="hero">
        <h1>{site?.site.title || "Blog"}</h1>
        {site?.site.tagline && <p className="lead">{site.site.tagline}</p>}
      </section>

      <div className="toolbar">
        <label className="search-field">
          <span className="sr-only">Buscar publicaciones</span>
          <input
            type="search"
            placeholder="Buscar publicaciones…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={100}
          />
        </label>
        {tag && (
          <button className="tag tag-active" onClick={clearTag} aria-label={`Quitar filtro de etiqueta ${tag}`}>
            #{tag} <span aria-hidden="true">✕</span>
          </button>
        )}
      </div>

      {isPending ? (
        <Loading label="Cargando publicaciones">
          <div className="grid">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} card />
            ))}
          </div>
        </Loading>
      ) : isError ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : data.items.length === 0 ? (
        <Empty title={q || tag ? "Sin resultados" : "Todavía no hay publicaciones"}>
          {(q || tag) && <p>Prueba con otra búsqueda o quita el filtro.</p>}
        </Empty>
      ) : (
        <>
          <p className="result-count" aria-live="polite">
            {data.total} {data.total === 1 ? "publicación" : "publicaciones"}
          </p>
          <div className="grid" style={{ opacity: isPlaceholderData ? 0.6 : 1 }}>
            {data.items.map((p) => (
              <PostCard key={p.slug} post={p} />
            ))}
          </div>
          <Pagination page={data.page} pages={data.pages} onChange={go} />
        </>
      )}
    </>
  );
}
