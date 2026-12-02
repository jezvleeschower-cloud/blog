import { useEffect, useRef, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router";
import { Highlight } from "../../components/Highlight";
import { Seo } from "../../components/Seo";
import { ErrorState } from "../../components/States";
import { useDebounce } from "../../hooks/useDebounce";
import { api } from "../../lib/api";
import type { SearchHit } from "../../lib/types";

/**
 * Acepta el término solo (fastapi) o escrito como comando: grep "fastapi", grep -i 'fast api'.
 * Las opciones (-i, -n…) se ignoran: la búsqueda ya no distingue mayúsculas.
 */
export function parseGrep(input: string): string {
  let s = input.trim();
  if (/^grep(\s|$)/i.test(s)) s = s.slice(4).trim();
  s = s.replace(/^(-[a-zA-Z]+\s+)+/, "");
  const quoted = s.match(/^(["'])(.*?)\1?$/);
  if (quoted) s = quoted[2];
  return s.trim();
}

const SECTIONS = [
  { key: "posts", label: "publicaciones", dir: "blog/" },
  { key: "projects", label: "proyectos", dir: "proyectos/" },
  { key: "career", label: "carrera", dir: "carrera/" },
] as const;

const FIELD: Record<string, string> = {
  title: "título",
  excerpt: "resumen",
  content: "contenido",
  description: "descripción",
  technologies: "tecnologías",
};

function hitLink(h: SearchHit): string {
  if (h.kind === "post") return `/blog/${encodeURIComponent(h.ref)}`;
  if (h.kind === "project") return `/proyectos#${encodeURIComponent(h.ref)}`;
  return `/carrera#${encodeURIComponent(h.ref)}`;
}

export function GrepPage() {
  const [params, setParams] = useSearchParams();
  const [input, setInput] = useState(() => {
    const q = params.get("q");
    return q ? `grep "${q}"` : "";
  });
  const term = useDebounce(parseGrep(input), 300);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => inputRef.current?.focus(), []);

  // El término queda en la URL (?q=) para poder compartir la búsqueda.
  useEffect(() => {
    setParams(
      (p) => {
        term.length >= 2 ? p.set("q", term) : p.delete("q");
        return p;
      },
      { replace: true },
    );
  }, [term, setParams]);

  const enabled = term.length >= 2;
  const { data, isFetching, isError, error, refetch } = useQuery({
    queryKey: ["grep", term],
    queryFn: ({ signal }) => api.search(term, signal),
    enabled,
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <Seo title="grep" description="Busca texto en publicaciones, proyectos y carrera." />
      <section className="terminal" aria-labelledby="grep-title">
        <div className="terminal-bar" aria-hidden="true">
          <span />
          <span />
          <span />
          <p>visitante@blog: ~</p>
        </div>
        <div className="terminal-body">
          <h1 id="grep-title" className="sr-only">
            Buscador grep
          </h1>
          <label className="prompt">
            <span className="prompt-sign" aria-hidden="true">
              $
            </span>
            <span className="sr-only">Comando de búsqueda</span>
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder='grep "fastapi"'
              spellCheck={false}
              autoComplete="off"
              maxLength={120}
            />
          </label>

          {!enabled ? (
            <p className="term-muted">
              Escribe al menos 2 caracteres. Ejemplo: <code>grep "react"</code>. Busca en publicaciones,
              proyectos y carrera.
            </p>
          ) : isError ? (
            <ErrorState error={error} onRetry={() => refetch()} />
          ) : !data ? (
            <p className="term-muted" role="status">
              buscando…
            </p>
          ) : (
            <div aria-live="polite" aria-busy={isFetching}>
              <p className="term-muted">
                {data.total === 0
                  ? `grep: "${data.query}": sin coincidencias`
                  : `${data.total} ${data.total === 1 ? "coincidencia" : "coincidencias"} para "${data.query}"`}
              </p>
              {SECTIONS.map(({ key, label, dir }) => {
                const hits = data.sections[key];
                if (!hits.length) return null;
                return (
                  <section key={key} className="grep-section">
                    <h2>
                      <span className="term-dir">{dir}</span> {label} ({hits.length})
                    </h2>
                    <ul>
                      {hits.map((h) => (
                        <li key={`${h.kind}-${h.ref}`} className="grep-hit">
                          <Link to={hitLink(h)} className="grep-title">
                            {h.title}
                          </Link>
                          <span className="term-field">:{FIELD[h.field] ?? h.field}:</span>
                          <p className="grep-snippet">
                            <Highlight text={h.snippet} ranges={h.matches} />
                          </p>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
