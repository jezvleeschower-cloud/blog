import { useSite } from "../features/site/useSite";

interface Props {
  title?: string;
  description?: string;
  image?: string | null;
  type?: "website" | "article";
  publishedAt?: string | null;
  noindex?: boolean;
}

/**
 * Metaetiquetas por página. React 19 sube <title>, <meta> y <link> al <head> por sí solo,
 * así que no hace falta react-helmet. Usa el SEO global de Ajustes como respaldo.
 */
export function Seo({ title, description, image, type = "website", publishedAt, noindex }: Props) {
  const { data } = useSite();
  const siteTitle = data?.seo.default_title || data?.site.title || "Blog";
  const fullTitle = title ? `${title} · ${siteTitle}` : siteTitle;
  const desc = description || data?.seo.default_description || data?.site.description || "";
  const img = image ?? data?.seo.og_image?.url ?? null;
  const abs = (u: string) => new URL(u, location.origin).href;
  const indexable = !noindex && (data?.seo.indexable ?? true);

  return (
    <>
      <title>{fullTitle}</title>
      {desc && <meta name="description" content={desc} />}
      <meta name="robots" content={indexable ? "index,follow" : "noindex,nofollow"} />
      <link rel="canonical" href={abs(location.pathname)} />
      <meta property="og:site_name" content={siteTitle} />
      <meta property="og:title" content={title || siteTitle} />
      {desc && <meta property="og:description" content={desc} />}
      <meta property="og:type" content={type} />
      <meta property="og:url" content={abs(location.pathname)} />
      {img && <meta property="og:image" content={abs(img)} />}
      {publishedAt && <meta property="article:published_time" content={publishedAt} />}
      <meta name="twitter:card" content={img ? "summary_large_image" : "summary"} />
    </>
  );
}
