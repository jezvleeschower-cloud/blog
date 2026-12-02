import { useEffect, useMemo, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router";
import { Seo } from "../../components/Seo";
import { ErrorState, Loading, Skeleton } from "../../components/States";
import { TagChip } from "../../components/TagChip";
import { ApiError, api } from "../../lib/api";
import { formatDate } from "../../lib/format";
import { sanitizeHtml } from "../../lib/sanitize";
import { NotFoundPage } from "../../pages/NotFoundPage";

export function PostPage() {
  const { slug = "" } = useParams();
  const { data: post, isPending, isError, error, refetch } = useQuery({
    queryKey: ["post", slug],
    queryFn: ({ signal }) => api.post(slug, signal),
    retry: (n, e) => !(e instanceof ApiError && e.status === 404) && n < 2,
  });
  const html = useMemo(() => (post ? sanitizeHtml(post.content_html) : ""), [post]);
  const body = useRef<HTMLDivElement>(null);

  // Resaltado de sintaxis: se carga solo en las páginas de publicación (import dinámico).
  useEffect(() => {
    const el = body.current;
    if (!el || !html || !el.querySelector("pre code")) return;
    let cancelled = false;
    import("../../lib/highlight").then(({ highlightAll }) => {
      if (!cancelled) highlightAll(el);
    });
    return () => {
      cancelled = true;
    };
  }, [html]);

  if (isPending)
    return (
      <Loading label="Cargando publicación">
        <Skeleton lines={8} />
      </Loading>
    );
  if (isError) {
    if (error instanceof ApiError && error.status === 404) return <NotFoundPage what="publicación" />;
    return <ErrorState error={error} onRetry={() => refetch()} />;
  }

  return (
    <article className="post">
      <Seo
        title={post.title}
        description={post.excerpt}
        image={post.cover?.url}
        type="article"
        publishedAt={post.published_at}
      />
      <p className="back">
        <Link to="/">← Todas las publicaciones</Link>
      </p>
      <header className="post-header">
        <h1>{post.title}</h1>
        <p className="meta">
          {post.published_at && <time dateTime={post.published_at}>{formatDate(post.published_at)}</time>}
          <span aria-hidden="true"> · </span>
          {post.reading_minutes} min de lectura
        </p>
        {post.tags.length > 0 && (
          <div className="tags">
            {post.tags.map((t) => (
              <TagChip key={t.id} tag={t} />
            ))}
          </div>
        )}
      </header>
      {post.cover && (
        <img className="post-cover" src={post.cover.url} alt={post.cover.alt_text || ""} />
      )}
      {/* HTML saneado dos veces: en el backend al guardar y aquí con DOMPurify */}
      <div ref={body} className="prose" dangerouslySetInnerHTML={{ __html: html }} />
    </article>
  );
}
