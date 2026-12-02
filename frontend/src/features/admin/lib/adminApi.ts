import type { Page } from "../../../lib/types";
import { adminFetch } from "./session";
import type {
  AdminCareer, AdminPost, AdminPostItem, AdminProject, AllSettings, Build, CareerInput, Media,
  MetricsOverview, PostInput, PostMetrics, ProjectInput, TagWithCount, User,
} from "./types";

type Params = Record<string, string | number | boolean | undefined | null>;

function qs(params: Params): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  return p.size ? `?${p}` : "";
}

const get = <T>(path: string, params: Params = {}, signal?: AbortSignal) => adminFetch<T>(path + qs(params), { signal });
const send = <T>(method: string, path: string, json?: unknown) => adminFetch<T>(path, { method, json });

export interface ListParams extends Params {
  q?: string;
  page?: number;
  page_size?: number;
}

export const adminApi = {
  me: () => get<User>("/auth/me"),

  posts: {
    list: (p: ListParams & { status?: string; tag?: string; sort?: string; order?: string }, s?: AbortSignal) =>
      get<Page<AdminPostItem>>("/admin/posts", p, s),
    get: (id: string) => get<AdminPost>(`/admin/posts/${id}`),
    create: (b: PostInput) => send<AdminPost>("POST", "/admin/posts", b),
    update: (id: string, b: Partial<PostInput>) => send<AdminPost>("PATCH", `/admin/posts/${id}`, b),
    remove: (id: string) => send<void>("DELETE", `/admin/posts/${id}`),
    duplicate: (id: string) => send<AdminPost>("POST", `/admin/posts/${id}/duplicate`),
  },

  tags: {
    list: (p: ListParams, s?: AbortSignal) => get<Page<TagWithCount>>("/admin/tags", p, s),
    create: (b: { name: string; color: string }) => send<TagWithCount>("POST", "/admin/tags", b),
    update: (id: string, b: { name?: string; color?: string }) => send<TagWithCount>("PATCH", `/admin/tags/${id}`, b),
    remove: (id: string) => send<void>("DELETE", `/admin/tags/${id}`),
  },

  media: {
    list: (p: ListParams, s?: AbortSignal) => get<Page<Media>>("/admin/media", p, s),
    upload: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return adminFetch<Media>("/admin/media", { method: "POST", form });
    },
    update: (id: string, alt_text: string) => send<Media>("PATCH", `/admin/media/${id}`, { alt_text }),
    remove: (id: string) => send<void>("DELETE", `/admin/media/${id}`),
  },

  projects: {
    list: (p: ListParams & { visible?: boolean }, s?: AbortSignal) => get<Page<AdminProject>>("/admin/projects", p, s),
    create: (b: ProjectInput) => send<AdminProject>("POST", "/admin/projects", b),
    update: (id: string, b: Partial<ProjectInput>) => send<AdminProject>("PATCH", `/admin/projects/${id}`, b),
    remove: (id: string) => send<void>("DELETE", `/admin/projects/${id}`),
    reorder: (ids: string[]) => send<unknown>("POST", "/admin/projects/reorder", { ids }),
  },

  career: {
    list: (p: ListParams & { type?: string; visible?: boolean }, s?: AbortSignal) =>
      get<Page<AdminCareer>>("/admin/career", p, s),
    create: (b: CareerInput) => send<AdminCareer>("POST", "/admin/career", b),
    update: (id: string, b: Partial<CareerInput>) => send<AdminCareer>("PATCH", `/admin/career/${id}`, b),
    remove: (id: string) => send<void>("DELETE", `/admin/career/${id}`),
  },

  settings: {
    get: () => get<AllSettings>("/admin/settings"),
    /** Devuelve SOLO la sección guardada (no todos los ajustes). */
    put: <K extends keyof AllSettings>(section: K, b: AllSettings[K]) =>
      send<AllSettings[K]>("PUT", `/admin/settings/${section}`, b),
    profile: (b: { email: string; current_password: string }) => send<User>("PATCH", "/admin/settings/profile", b),
    password: (b: { current_password: string; new_password: string }) =>
      send<void>("POST", "/admin/settings/password", b),
  },

  builds: {
    list: () => get<Build[]>("/admin/site/builds"),
    get: (id: string) => get<Build>(`/admin/site/builds/${id}`),
    create: (b: { kind: "post" | "section"; ref: string }) => send<Build>("POST", "/admin/site/builds", b),
  },

  metrics: {
    overview: (p: { from?: string; to?: string; granularity?: string }, s?: AbortSignal) =>
      get<MetricsOverview>("/admin/metrics/overview", p, s),
    post: (id: string, p: { from?: string; to?: string; granularity?: string }, s?: AbortSignal) =>
      get<PostMetrics>(`/admin/metrics/posts/${id}`, p, s),
    health: () => get<{ generator: boolean; metrics: boolean }>("/admin/integrations/health"),
  },
};
