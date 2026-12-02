// Cliente HTTP mínimo para el API del CMS. Las rutas son relativas: en desarrollo las
// reenvía Vite y en Docker las reenvía nginx, así que no hay URLs fijas en el código.
import type {
  CareerEntry, Page, Post, PostListItem, Project, PublicAbout, PublicConfig, SearchResponse,
} from "./types";

/** Error uniforme del backend: { error: { code, message, details } } */
export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

async function get<T>(path: string, params?: Record<string, string | number | undefined>, signal?: AbortSignal): Promise<T> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params ?? {})) {
    if (v !== undefined && v !== "") qs.set(k, String(v));
  }
  const url = qs.size ? `${path}?${qs}` : path;
  let res: Response;
  try {
    res = await fetch(url, { headers: { Accept: "application/json" }, signal });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiError(0, "network_error", "No se pudo conectar con el servidor.");
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const err = body?.error;
    throw new ApiError(res.status, err?.code ?? "http_error", err?.message ?? `Error ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  posts: (p: { page?: number; q?: string; tag?: string }, signal?: AbortSignal) =>
    get<Page<PostListItem>>("/public/posts", { page: p.page, q: p.q, tag: p.tag, page_size: 9 }, signal),
  post: (slug: string, signal?: AbortSignal) =>
    get<Post>(`/public/posts/${encodeURIComponent(slug)}`, undefined, signal),
  projects: (signal?: AbortSignal) => get<Project[]>("/public/projects", undefined, signal),
  career: (signal?: AbortSignal) => get<CareerEntry[]>("/public/career", undefined, signal),
  about: (signal?: AbortSignal) => get<PublicAbout>("/public/about", undefined, signal),
  search: (q: string, signal?: AbortSignal) => get<SearchResponse>("/public/search", { q }, signal),
  config: (signal?: AbortSignal) => get<PublicConfig>("/public/config", undefined, signal),
};
