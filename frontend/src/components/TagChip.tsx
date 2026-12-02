import type { CSSProperties } from "react";
import { Link } from "react-router";
import type { Tag } from "../lib/types";

/** El color de la etiqueta solo se acepta si es un hex válido (viene del CMS). */
const safeColor = (c: string) => (/^#[0-9a-fA-F]{3,8}$/.test(c) ? c : undefined);

export function TagChip({ tag }: { tag: Tag }) {
  return (
    <Link
      to={`/?tag=${encodeURIComponent(tag.slug)}`}
      className="tag"
      style={{ "--tag-color": safeColor(tag.color) } as CSSProperties}
    >
      #{tag.name}
    </Link>
  );
}
