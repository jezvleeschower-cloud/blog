import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { useDebounce } from "../../../hooks/useDebounce";
import { Modal } from "../components/Modal";
import { adminApi } from "../lib/adminApi";
import { ADMIN_NAV } from "./nav";

interface Item {
  id: string;
  label: string;
  hint: string;
  to: string;
}

const ACTIONS: Item[] = [
  { id: "new-post", label: "Nuevo post", hint: "acción", to: "/panel/posts/nuevo" },
  ...ADMIN_NAV.map((n) => ({ id: n.to, label: n.label, hint: "sección", to: n.to })),
];

/** Buscador rápido (Ctrl+K): secciones, acciones y posts por título. Navegable con flechas. */
export function QuickSearch({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const dq = useDebounce(q.trim(), 200);
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);

  const posts = useQuery({
    queryKey: ["admin", "quick", dq],
    queryFn: ({ signal }) => adminApi.posts.list({ q: dq, page_size: 6 }, signal),
    enabled: open && dq.length >= 2,
  });

  const items = useMemo<Item[]>(() => {
    const needle = q.trim().toLowerCase();
    const base = ACTIONS.filter((a) => !needle || a.label.toLowerCase().includes(needle));
    const found = (dq.length >= 2 ? posts.data?.items ?? [] : []).map((p) => ({
      id: p.id, label: p.title, hint: "post", to: `/panel/posts/${p.id}`,
    }));
    return [...base, ...found];
  }, [q, dq, posts.data]);

  useEffect(() => setActive(0), [q]);
  useEffect(() => {
    if (open) {
      setQ("");
      setTimeout(() => input.current?.focus(), 0);
    }
  }, [open]);

  const go = (it: Item | undefined) => {
    if (!it) return;
    onClose();
    navigate(it.to);
  };

  return (
    <Modal open={open} title="Buscar en el panel" onClose={onClose}>
      <input
        ref={input}
        className="input input-lg"
        placeholder="Secciones, acciones o títulos de posts…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        role="combobox"
        aria-expanded="true"
        aria-controls="qs-list"
        aria-activedescendant={items[active] ? `qs-${active}` : undefined}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, items.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === "Enter") {
            e.preventDefault();
            go(items[active]);
          }
        }}
      />
      <ul id="qs-list" role="listbox" className="qs-list">
        {items.map((it, i) => (
          <li
            key={it.id}
            id={`qs-${i}`}
            role="option"
            aria-selected={i === active}
            className={i === active ? "is-active" : undefined}
            onMouseEnter={() => setActive(i)}
            onClick={() => go(it)}
          >
            <span>{it.label}</span>
            <span className="muted">{it.hint}</span>
          </li>
        ))}
        {items.length === 0 && <li className="muted">Sin resultados</li>}
      </ul>
    </Modal>
  );
}
