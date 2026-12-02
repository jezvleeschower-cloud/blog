// Validación previa en el navegador (el backend vuelve a validar por la firma binaria).
export const ALLOWED_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];
export const MAX_BYTES = 5 * 1024 * 1024;

export function validateUpload(f: File): string | null {
  if (!ALLOWED_TYPES.includes(f.type)) return `${f.name}: solo se permiten PNG, JPEG, GIF o WebP.`;
  if (f.size > MAX_BYTES) return `${f.name}: pesa ${(f.size / 1024 / 1024).toFixed(1)} MB (máximo 5 MB).`;
  return null;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
