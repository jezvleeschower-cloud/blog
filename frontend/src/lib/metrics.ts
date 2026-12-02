// Beacon de métricas para una SPA. El `beacon.js` del servicio metrics-navigation solo envía
// un PAGEVIEW al cargar la página, así que aquí se envía el mismo formato de evento
// (POST {key, site, events}) a /v1/collect en cada cambio de ruta, más un ENGAGEMENT
// con tiempo y scroll al salir de cada ruta. Respeta Do Not Track y Global Privacy Control.
import type { PublicConfig } from "./types";

type EventType = "PAGEVIEW" | "ENGAGEMENT";

interface Tracker {
  pageview(path: string): void;
  leave(): void;
}

const noop: Tracker = { pageview() {}, leave() {} };

function uuid(): string {
  if (crypto?.randomUUID) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function stored(store: Storage, key: string): string {
  try {
    const v = store.getItem(key);
    if (v) return v;
    const nv = uuid();
    store.setItem(key, nv);
    return nv;
  } catch {
    return uuid(); // modo privado: id efímero
  }
}

function privacyOptOut(): boolean {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return nav.doNotTrack === "1" || nav.globalPrivacyControl === true;
}

export function createTracker(cfg: PublicConfig | undefined): Tracker {
  if (!cfg?.metrics_beacon_key || !cfg.metrics_beacon_url || privacyOptOut()) return noop;
  let endpoint: string;
  try {
    endpoint = new URL("/v1/collect", cfg.metrics_beacon_url).href;
  } catch {
    return noop;
  }

  // Visitante rota cada día (igual que el beacon oficial); sesión por pestaña.
  const day = new Date().toISOString().slice(0, 10);
  const visitor = stored(localStorage, `mcr_vid_${day}`);
  const session = stored(sessionStorage, "mcr_sid");

  let current: { path: string; start: number; maxScroll: number; sent: boolean } | null = null;

  const onScroll = () => {
    if (!current) return;
    const doc = document.documentElement;
    const scrollable = Math.max(1, doc.scrollHeight - window.innerHeight);
    current.maxScroll = Math.max(current.maxScroll, Math.min(1, window.scrollY / scrollable));
  };
  window.addEventListener("scroll", onScroll, { passive: true });

  function send(type: EventType, path: string, extra: Record<string, unknown> = {}) {
    const event = {
      id: uuid(),
      type,
      ts: new Date().toISOString(),
      path,
      host: location.host,
      referrer: document.referrer || null,
      session,
      visitor,
      screen: `${screen.width}x${screen.height}`,
      language: navigator.language || null,
      utm: utm(),
      ...extra,
    };
    const body = JSON.stringify({ key: cfg!.metrics_beacon_key, site: cfg!.metrics_site, events: [event] });
    // fetch con keepalive sobrevive al cierre de la pestaña y, a diferencia de sendBeacon,
    // permite Content-Type JSON con CORS. Los errores se ignoran: medir nunca rompe la página.
    fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
      mode: "cors",
      credentials: "omit",
    }).catch(() => {});
  }

  function leave() {
    if (!current || current.sent) return;
    current.sent = true;
    const seconds = Math.round((Date.now() - current.start) / 1000);
    send("ENGAGEMENT", current.path, { durationMs: seconds * 1000, scroll: current.maxScroll });
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") leave();
  });
  window.addEventListener("pagehide", leave);

  return {
    pageview(path) {
      if (current?.path === path) return;
      leave();
      current = { path, start: Date.now(), maxScroll: 0, sent: false };
      send("PAGEVIEW", path);
    },
    leave,
  };
}

function utm(): Record<string, string> {
  const out: Record<string, string> = {};
  const params = new URLSearchParams(location.search);
  for (const k of ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"]) {
    const v = params.get(k);
    if (v) out[k] = v.slice(0, 200);
  }
  return out;
}
