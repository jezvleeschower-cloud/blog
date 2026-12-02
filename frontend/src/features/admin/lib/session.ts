// Sesión del panel.
// - El access token (15 min) vive solo en memoria: no lo puede leer otra pestaña ni queda en disco.
// - El refresh token va en sessionStorage: sobrevive a recargar la página pero se borra al cerrar
//   la pestaña. El backend lo entrega en el cuerpo (no en cookie httpOnly), así que esta es la
//   opción menos expuesta disponible; la CSP y el saneado de HTML reducen el riesgo de XSS.
import { ApiError } from "../../../lib/api";
import type { TokenPair } from "./types";

const RT_KEY = "blog.admin.rt";
let accessToken: string | null = null;
let refreshing: Promise<boolean> | null = null;
const listeners = new Set<() => void>();

export const session = {
  hasRefresh: () => {
    try {
      return !!sessionStorage.getItem(RT_KEY);
    } catch {
      return false;
    }
  },
  set(tokens: TokenPair) {
    accessToken = tokens.access_token;
    try {
      sessionStorage.setItem(RT_KEY, tokens.refresh_token);
    } catch {
      /* sin almacenamiento: la sesión dura lo que dure el access token */
    }
  },
  clear() {
    accessToken = null;
    try {
      sessionStorage.removeItem(RT_KEY);
    } catch {
      /* nada */
    }
    listeners.forEach((fn) => fn());
  },
  /** Se avisa cuando la sesión caduca y no se pudo renovar. */
  onExpire(fn: () => void): () => void {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
};

async function parseError(res: Response): Promise<ApiError> {
  const body = await res.json().catch(() => null);
  const err = body?.error;
  let message: string = err?.message ?? `Error ${res.status}`;
  // Errores de validación: se muestra el primer campo con problema.
  if (err?.code === "validation_error" && Array.isArray(err.details) && err.details[0]) {
    const d = err.details[0];
    const field = Array.isArray(d.loc) ? d.loc.filter((x: unknown) => x !== "body").join(".") : "";
    if (d.msg) message = field ? `${field}: ${d.msg}` : d.msg;
  }
  return new ApiError(res.status, err?.code ?? "http_error", message);
}

/** Renueva el access token una sola vez aunque varias peticiones fallen a la vez. */
export function refreshSession(): Promise<boolean> {
  if (refreshing) return refreshing;
  let rt: string | null = null;
  try {
    rt = sessionStorage.getItem(RT_KEY);
  } catch {
    rt = null;
  }
  if (!rt) return Promise.resolve(false);
  const token = rt;
  // Un fallo de red o un 5xx (p. ej. el servidor reiniciándose) no significa que la sesión
  // haya caducado: se reintenta con espera creciente. Solo un 4xx da la sesión por perdida.
  const attempt = async (n: number): Promise<boolean> => {
    try {
      const res = await fetch("/auth/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: token }),
      });
      if (res.ok) {
        session.set((await res.json()) as TokenPair);
        return true;
      }
      if (res.status < 500) return false;
    } catch {
      /* red caída: se reintenta */
    }
    if (n >= 2) return false;
    await new Promise((r) => setTimeout(r, 600 * (n + 1)));
    return attempt(n + 1);
  };
  refreshing = attempt(0).finally(() => {
    refreshing = null;
  });
  return refreshing;
}

type Body = { json?: unknown; form?: FormData };

/** fetch autenticado: añade el Bearer, renueva una vez si hay 401 y uniforma errores. */
export async function adminFetch<T>(
  path: string,
  init: { method?: string; signal?: AbortSignal } & Body = {},
  retried = false,
): Promise<T> {
  if (!accessToken && !retried && session.hasRefresh()) await refreshSession();
  const headers: Record<string, string> = { Accept: "application/json" };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  let body: BodyInit | undefined;
  if (init.form) body = init.form;
  else if (init.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(init.json);
  }
  let res: Response;
  try {
    res = await fetch(path, { method: init.method ?? "GET", headers, body, signal: init.signal });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiError(0, "network_error", "No se pudo conectar con el servidor.");
  }
  if (res.status === 401 && !retried && !path.startsWith("/auth/login")) {
    if (await refreshSession()) return adminFetch<T>(path, init, true);
    session.clear();
  }
  if (!res.ok) throw await parseError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export async function login(email: string, password: string): Promise<void> {
  const tokens = await adminFetch<TokenPair>("/auth/login", { method: "POST", json: { email, password } });
  session.set(tokens);
}
