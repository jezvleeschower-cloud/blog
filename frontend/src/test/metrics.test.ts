// Beacon de métricas: formato del evento y respeto a Do Not Track.
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTracker } from "../lib/metrics";

const cfg = { metrics_beacon_url: "http://metrics.test", metrics_beacon_key: "pk_live_blog_test_1234", metrics_site: "blog" };

afterEach(() => {
  Object.defineProperty(navigator, "doNotTrack", { value: null, configurable: true });
});

describe("createTracker", () => {
  it("envía PAGEVIEW con el formato del colector y ENGAGEMENT al cambiar de ruta", () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response(null, { status: 202 }));
    vi.stubGlobal("fetch", fetchMock);
    const t = createTracker(cfg);
    t.pageview("/blog/hola");
    t.pageview("/blog/hola"); // misma ruta: no se repite
    t.pageview("/proyectos");

    const bodies = fetchMock.mock.calls.map(([, init]) => JSON.parse((init as RequestInit).body as string));
    expect(fetchMock.mock.calls[0][0]).toBe("http://metrics.test/v1/collect");
    expect(bodies.map((b) => [b.events[0].type, b.events[0].path])).toEqual([
      ["PAGEVIEW", "/blog/hola"],
      ["ENGAGEMENT", "/blog/hola"],
      ["PAGEVIEW", "/proyectos"],
    ]);
    expect(bodies[0]).toMatchObject({ key: cfg.metrics_beacon_key, site: "blog" });
    expect(bodies[0].events[0]).toHaveProperty("session");
    expect((fetchMock.mock.calls[0][1] as RequestInit).credentials).toBe("omit");
  });

  it("no envía nada con Do Not Track o sin clave", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    createTracker({ ...cfg, metrics_beacon_key: "" }).pageview("/");
    Object.defineProperty(navigator, "doNotTrack", { value: "1", configurable: true });
    createTracker(cfg).pageview("/");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
