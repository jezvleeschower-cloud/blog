// Manejo de sesión del panel: renovación automática del access token y cierre al caducar.
import { beforeEach, describe, expect, it, vi } from "vitest";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function fresh() {
  vi.resetModules(); // cada prueba empieza sin access token en memoria
  return import("../features/admin/lib/session");
}

describe("adminFetch", () => {
  beforeEach(() => sessionStorage.setItem("blog.admin.rt", "rt-viejo"));

  it("con 401 renueva una vez, guarda los nuevos tokens y reintenta", async () => {
    const { adminFetch } = await fresh();
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/auth/refresh") return json(200, { access_token: "at-nuevo", refresh_token: "rt-nuevo" });
      const auth = (init?.headers as Record<string, string>)?.Authorization;
      return auth === "Bearer at-nuevo" ? json(200, { ok: true }) : json(401, { error: { code: "unauthorized", message: "x" } });
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(adminFetch("/admin/posts")).resolves.toEqual({ ok: true });
    expect(sessionStorage.getItem("blog.admin.rt")).toBe("rt-nuevo");
    expect(fetchMock.mock.calls.filter(([u]) => u === "/auth/refresh")).toHaveLength(1);
  });

  it("varias peticiones con 401 a la vez comparten una sola renovación", async () => {
    const { adminFetch } = await fresh();
    let refreshes = 0;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/auth/refresh") {
        refreshes++;
        await new Promise((r) => setTimeout(r, 20));
        return json(200, { access_token: "at2", refresh_token: "rt2" });
      }
      const auth = (init?.headers as Record<string, string>)?.Authorization;
      return auth === "Bearer at2" ? json(200, {}) : json(401, {});
    }));
    await Promise.all([adminFetch("/a"), adminFetch("/b"), adminFetch("/c")]);
    expect(refreshes).toBe(1);
  });

  it("si la renovación es rechazada, cierra la sesión y avisa", async () => {
    const { adminFetch, session } = await fresh();
    const expired = vi.fn();
    session.onExpire(expired);
    vi.stubGlobal("fetch", vi.fn(async () => json(401, { error: { code: "unauthorized", message: "La sesión fue cerrada" } })));
    await expect(adminFetch("/admin/posts")).rejects.toMatchObject({ status: 401 });
    expect(sessionStorage.getItem("blog.admin.rt")).toBeNull();
    expect(expired).toHaveBeenCalled();
  });

  it("un fallo de red al renovar se reintenta y no borra la sesión", async () => {
    vi.useFakeTimers();
    const { refreshSession } = await fresh();
    let calls = 0;
    vi.stubGlobal("fetch", vi.fn(async () => {
      calls++;
      if (calls < 3) throw new TypeError("Failed to fetch");
      return json(200, { access_token: "a", refresh_token: "r" });
    }));
    const p = refreshSession();
    await vi.runAllTimersAsync();
    await expect(p).resolves.toBe(true);
    expect(calls).toBe(3);
    vi.useRealTimers();
  });

  it("muestra el campo con error en las respuestas de validación", async () => {
    const { adminFetch } = await fresh();
    vi.stubGlobal("fetch", vi.fn(async (url: string) =>
      url === "/auth/refresh"
        ? json(200, { access_token: "a", refresh_token: "r" })
        : json(422, { error: { code: "validation_error", message: "Datos inválidos", details: [{ loc: ["body", "title"], msg: "Field required" }] } }),
    ));
    await expect(adminFetch("/admin/posts", { method: "POST", json: {} })).rejects.toMatchObject({ message: "title: Field required" });
  });
});
