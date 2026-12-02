// Gráficas en SVG propio (sin librería). Paleta validada con validate_palette.js en claro y
// oscuro: serie 1 azul (vistas), serie 2 naranja (sesiones). Línea 2px, marcadores r=4 con
// anillo del color de la superficie, rejilla de 1px, leyenda + etiqueta al final de cada serie,
// cruceta con tooltip al pasar el ratón y tabla alternativa para lectores de pantalla.
import { useMemo, useRef, useState } from "react";

export interface Series {
  key: string;
  label: string;
  color: string; // variable CSS: "var(--series-1)"
  values: number[];
}

const nf = new Intl.NumberFormat("es-MX");
const compact = new Intl.NumberFormat("es-MX", { notation: "compact", maximumFractionDigits: 1 });

/** Marcas de eje "redondas": 0, 5, 10… o 0, 1K, 2K… */
function niceTicks(max: number, count = 4): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw;
  const top = Math.ceil(max / step) * step;
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
}
const tickLabel = (v: number, top: number) => (top >= 10_000 ? compact.format(v) : nf.format(v));

export function LineChart({
  labels, series, height = 260, title, formatLabel,
}: { labels: string[]; series: Series[]; height?: number; title: string; formatLabel: (l: string) => string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);
  const W = 720;
  const pad = { top: 16, right: 92, bottom: 28, left: 44 };
  const iw = W - pad.left - pad.right;
  const ih = height - pad.top - pad.bottom;
  const n = labels.length;

  const max = Math.max(0, ...series.flatMap((s) => s.values));
  const ticks = useMemo(() => niceTicks(max), [max]);
  const top = ticks[ticks.length - 1];
  const x = (i: number) => pad.left + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw);
  const y = (v: number) => pad.top + ih - (v / top) * ih;

  // Etiquetas del eje X: como mucho ~7, repartidas.
  const every = Math.max(1, Math.ceil(n / 7));

  // Etiquetas al final de cada línea; si chocan, se separan verticalmente.
  const ends = series
    .map((s) => ({ s, v: s.values[n - 1] ?? 0, y: y(s.values[n - 1] ?? 0) }))
    .sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 16) ends[i].y = ends[i - 1].y + 16;

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * iw;
    setHover(Math.max(0, Math.min(n - 1, Math.round(n <= 1 ? 0 : (px / iw) * (n - 1)))));
  };

  return (
    <figure className="chart" ref={wrap}>
      <figcaption className="chart-head">
        <span className="chart-title">{title}</span>
        <span className="legend">
          {series.map((s) => (
            <span key={s.key} className="legend-item">
              <span className="legend-swatch" style={{ background: s.color }} aria-hidden="true" />
              {s.label}
            </span>
          ))}
        </span>
        <button type="button" className="link-btn" onClick={() => setShowTable((t) => !t)} aria-expanded={showTable}>
          {showTable ? "Ver gráfica" : "Ver tabla"}
        </button>
      </figcaption>

      {showTable ? (
        <div className="table-wrap">
          <table className="table table-compact">
            <thead>
              <tr>
                <th scope="col">Periodo</th>
                {series.map((s) => (
                  <th key={s.key} scope="col" className="num">{s.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {labels.map((l, i) => (
                <tr key={l}>
                  <td>{formatLabel(l)}</td>
                  {series.map((s) => (
                    <td key={s.key} className="num">{nf.format(s.values[i] ?? 0)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="chart-svg-wrap">
          <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label={`${title}. Usa "Ver tabla" para leer los valores.`}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={pad.left} x2={pad.left + iw} y1={y(t)} y2={y(t)} className="grid" />
                <text x={pad.left - 8} y={y(t)} className="axis" textAnchor="end" dominantBaseline="middle">
                  {tickLabel(t, top)}
                </text>
              </g>
            ))}
            {labels.map((l, i) =>
              i % every === 0 || i === n - 1 ? (
                <text key={l} x={x(i)} y={height - 8} className="axis" textAnchor="middle">
                  {formatLabel(l)}
                </text>
              ) : null,
            )}
            {series.map((s) => (
              <g key={s.key}>
                <path
                  d={s.values.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join("")}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {n > 0 && <circle cx={x(n - 1)} cy={y(s.values[n - 1] ?? 0)} r={4} fill={s.color} className="dot" />}
              </g>
            ))}
            {ends.map(({ s, v, y: ly }) => (
              <text key={s.key} x={x(n - 1) + 10} y={ly} className="end-label" dominantBaseline="middle">
                {nf.format(v)} {s.label.toLowerCase()}
              </text>
            ))}
            {hover !== null && (
              <g pointerEvents="none">
                <line x1={x(hover)} x2={x(hover)} y1={pad.top} y2={pad.top + ih} className="crosshair" />
                {series.map((s) => (
                  <circle key={s.key} cx={x(hover)} cy={y(s.values[hover] ?? 0)} r={4} fill={s.color} className="dot" />
                ))}
              </g>
            )}
            <rect
              x={pad.left}
              y={pad.top}
              width={iw}
              height={ih}
              fill="transparent"
              onPointerMove={onMove}
              onPointerLeave={() => setHover(null)}
            />
          </svg>
          {hover !== null && (
            <div
              className="tooltip"
              style={{ left: `${(x(hover) / W) * 100}%`, transform: x(hover) > W * 0.6 ? "translateX(-105%)" : "translateX(8px)" }}
              role="status"
            >
              <strong>{formatLabel(labels[hover])}</strong>
              {series.map((s) => (
                <span key={s.key}>
                  <i className="legend-swatch" style={{ background: s.color }} aria-hidden="true" />
                  {s.label}: <b>{nf.format(s.values[hover] ?? 0)}</b>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </figure>
  );
}

/**
 * Barras horizontales (una sola serie, sin leyenda: el título dice qué se mide).
 * Barras de 16px con extremo redondeado de 4px y valor en la punta.
 */
export function BarList({
  title, rows, empty = "Sin datos en este periodo", renderLabel,
}: {
  title: string;
  rows: { key: string; value: number }[];
  empty?: string;
  renderLabel?: (key: string) => React.ReactNode;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <figure className="chart">
      <figcaption className="chart-head">
        <span className="chart-title">{title}</span>
      </figcaption>
      {rows.length === 0 ? (
        <p className="muted chart-empty">{empty}</p>
      ) : (
        <table className="barlist">
          <caption className="sr-only">{title}</caption>
          <thead className="sr-only">
            <tr>
              <th scope="col">Elemento</th>
              <th scope="col">Visitas</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} title={`${r.key}: ${nf.format(r.value)}`}>
                <th scope="row" className="barlist-label">
                  {renderLabel ? renderLabel(r.key) : r.key}
                </th>
                <td className="barlist-cell">
                  <span className="bar" style={{ width: `${(r.value / max) * 100}%` }} aria-hidden="true" />
                  <span className="bar-value">{nf.format(r.value)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </figure>
  );
}

export function StatTile({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div className="stat">
      <p className="stat-label">{label}</p>
      <p className="stat-value">{nf.format(value)}</p>
      {hint && <p className="stat-hint">{hint}</p>}
    </div>
  );
}
