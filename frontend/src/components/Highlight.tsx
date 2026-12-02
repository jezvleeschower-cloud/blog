import { Fragment } from "react";

/**
 * Resalta rangos [inicio, fin) dentro de un texto plano usando <mark>, sin innerHTML:
 * el texto que viene del buscador nunca se interpreta como HTML.
 */
export function Highlight({ text, ranges }: { text: string; ranges: [number, number][] }) {
  const sorted = [...ranges]
    .filter(([a, b]) => a >= 0 && b > a && a < text.length)
    .sort((x, y) => x[0] - y[0]);
  const parts: { s: string; hit: boolean }[] = [];
  let pos = 0;
  for (const [a, b] of sorted) {
    if (a < pos) continue; // rangos solapados: se ignora el segundo
    if (a > pos) parts.push({ s: text.slice(pos, a), hit: false });
    parts.push({ s: text.slice(a, Math.min(b, text.length)), hit: true });
    pos = Math.min(b, text.length);
  }
  if (pos < text.length) parts.push({ s: text.slice(pos), hit: false });
  return (
    <>
      {parts.map((p, i) => (
        <Fragment key={i}>{p.hit ? <mark>{p.s}</mark> : p.s}</Fragment>
      ))}
    </>
  );
}
