// Filtro de periodo compartido por las vistas de métricas: atajos + rango propio + grano.
export interface RangeValue {
  from: string; // YYYY-MM-DD (inclusive)
  to: string;
  granularity: "day" | "hour";
}

const iso = (d: Date) => {
  const off = d.getTimezoneOffset() * 60_000;
  return new Date(d.getTime() - off).toISOString().slice(0, 10);
};

export function lastDays(n: number): RangeValue {
  const to = new Date();
  const from = new Date();
  from.setDate(to.getDate() - (n - 1));
  return { from: iso(from), to: iso(to), granularity: n <= 2 ? "hour" : "day" };
}

const days = (r: RangeValue) => Math.round((Date.parse(r.to) - Date.parse(r.from)) / 86_400_000) + 1;

const PRESETS = [
  { n: 1, label: "Hoy" },
  { n: 7, label: "7 días" },
  { n: 30, label: "30 días" },
  { n: 90, label: "90 días" },
  { n: 365, label: "1 año" },
];

export function DateRange({ value, onChange }: { value: RangeValue; onChange: (v: RangeValue) => void }) {
  const today = iso(new Date());
  const span = days(value);
  const hourAllowed = span <= 7;
  const set = (patch: Partial<RangeValue>) => {
    const next = { ...value, ...patch };
    if (days(next) > 7 && next.granularity === "hour") next.granularity = "day";
    if (next.from > next.to) return;
    onChange(next);
  };

  return (
    <div className="filters-row" role="group" aria-label="Periodo">
      <div className="segmented">
        {PRESETS.map((p) => {
          const r = lastDays(p.n);
          const active = r.from === value.from && r.to === value.to;
          return (
            <button key={p.n} type="button" aria-pressed={active} className={active ? "is-active" : undefined} onClick={() => onChange(r)}>
              {p.label}
            </button>
          );
        })}
      </div>
      <label className="inline-field">
        Desde
        <input type="date" className="input" value={value.from} max={value.to} onChange={(e) => e.target.value && set({ from: e.target.value })} />
      </label>
      <label className="inline-field">
        Hasta
        <input type="date" className="input" value={value.to} min={value.from} max={today} onChange={(e) => e.target.value && set({ to: e.target.value })} />
      </label>
      <label className="inline-field">
        Detalle
        <select className="input" value={value.granularity} onChange={(e) => set({ granularity: e.target.value as RangeValue["granularity"] })}>
          <option value="day">Por día</option>
          <option value="hour" disabled={!hourAllowed}>
            Por hora{hourAllowed ? "" : " (≤ 7 días)"}
          </option>
        </select>
      </label>
    </div>
  );
}

// Los cubos llegan en UTC pero representan días/horas de la zona del sitio (la misma que
// METRICS_TIMEZONE en el backend), así que se formatean en esa zona y no en la del navegador.
const SITE_TZ = "America/Mexico_City";
const dayFmt = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: SITE_TZ });
const hourFmt = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: SITE_TZ });

export function bucketLabel(granularity: "day" | "hour") {
  const fmt = granularity === "hour" ? hourFmt : dayFmt;
  return (b: string) => fmt.format(new Date(b));
}
