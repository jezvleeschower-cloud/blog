const dateFmt = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long", year: "numeric" });
const monthFmt = new Intl.DateTimeFormat("es-MX", { month: "short", year: "numeric" });

export function formatDate(iso: string | null | undefined): string {
  return iso ? dateFmt.format(new Date(iso)) : "";
}

/** Fechas "YYYY-MM-DD" del backend: se leen como fecha local para no desplazarse un día. */
export function formatMonth(isoDate: string | null | undefined): string {
  if (!isoDate) return "";
  const [y, m, d] = isoDate.split("-").map(Number);
  return monthFmt.format(new Date(y, (m ?? 1) - 1, d ?? 1));
}
