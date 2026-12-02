import { useEffect, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
import { useDebounce } from "../../../hooks/useDebounce";
import { formatDate } from "../../../lib/format";
import { useConfirm } from "../components/Confirm";
import { EmptyRow, PageHeader, Pager, SortHeader, StatusBadge, TableSkeleton, errorMessage } from "../components/ui";
import { adminApi } from "../lib/adminApi";
import type { AdminPostItem, PostStatus } from "../lib/types";

const COLS = 6;

export function PostsPage() {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get("page")) || 1);
  const status = params.get("status") ?? "";
  const tag = params.get("tag") ?? "";
  const sort = params.get("sort") ?? "updated_at";
  const order = (params.get("order") ?? "desc") as "asc" | "desc";
  const [q, setQ] = useState(params.get("q") ?? "");
  const dq = useDebounce(q.trim(), 300);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const qc = useQueryClient();
  const confirm = useConfirm();
  const navigate = useNavigate();

  const set = (patch: Record<string, string | null>, resetPage = true) =>
    setParams((p) => {
      for (const [k, v] of Object.entries(patch)) v ? p.set(k, v) : p.delete(k);
      if (resetPage) p.delete("page");
      return p;
    }, { replace: true });

  useEffect(() => {
    if (dq !== (params.get("q") ?? "")) set({ q: dq || null });
  }, [dq]);

  const filters = { q: dq, status, tag, sort, order, page, page_size: 20 };
  const list = useQuery({
    queryKey: ["admin", "posts", filters],
    queryFn: ({ signal }) => adminApi.posts.list(filters, signal),
    placeholderData: keepPreviousData,
  });
  const tags = useQuery({
    queryKey: ["admin", "tags", "all"],
    queryFn: ({ signal }) => adminApi.tags.list({ page_size: 100 }, signal),
  });

  // La selección se limpia al cambiar de página o de filtros.
  useEffect(() => setSelected(new Set()), [page, dq, status, tag, sort, order]);

  const invalidate = () => qc.invalidateQueries({ queryKey: ["admin", "posts"] });

  const duplicate = useMutation({
    mutationFn: adminApi.posts.duplicate,
    onSuccess: (p) => {
      invalidate();
      toast.success("Post duplicado como borrador", { action: { label: "Abrir", onClick: () => navigate(`/panel/posts/${p.id}`) } });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  async function remove(p: AdminPostItem) {
    const ok = await confirm({
      title: "Eliminar post",
      message: <>¿Eliminar «{p.title}»? Dejará de verse en el blog.</>,
      confirmLabel: "Eliminar",
      danger: true,
    });
    if (!ok) return;
    try {
      await adminApi.posts.remove(p.id);
      toast.success("Post eliminado");
      invalidate();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  /** Acciones masivas: se ejecutan una por una y se informa cuántas fallaron. */
  async function bulk(action: "publish" | "draft" | "delete") {
    const ids = [...selected];
    if (!ids.length) return;
    if (action === "delete") {
      const ok = await confirm({
        title: "Eliminar posts",
        message: `¿Eliminar ${ids.length} ${ids.length === 1 ? "post" : "posts"}? Dejarán de verse en el blog.`,
        confirmLabel: "Eliminar",
        danger: true,
      });
      if (!ok) return;
    }
    const results = await Promise.allSettled(
      ids.map((id) =>
        action === "delete"
          ? adminApi.posts.remove(id)
          : adminApi.posts.update(id, { status: action === "publish" ? "published" : "draft" }),
      ),
    );
    const failed = results.filter((r) => r.status === "rejected").length;
    const done = ids.length - failed;
    const verb = action === "delete" ? "eliminados" : action === "publish" ? "publicados" : "pasados a borrador";
    if (done) toast.success(`${done} ${verb}`);
    if (failed) toast.error(`${failed} no se pudieron actualizar`);
    setSelected(new Set());
    invalidate();
  }

  const items = list.data?.items ?? [];
  const allChecked = items.length > 0 && items.every((p) => selected.has(p.id));
  const toggleAll = () => setSelected(allChecked ? new Set() : new Set(items.map((p) => p.id)));
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  const onSort = (f: string) => set({ sort: f, order: sort === f && order === "desc" ? "asc" : "desc" }, false);

  return (
    <>
      <PageHeader
        title="Posts"
        actions={
          <Link className="btn btn-primary" to="/panel/posts/nuevo">
            + Nuevo post
          </Link>
        }
      />
      <div className="filters-row">
        <input className="input grow" type="search" placeholder="Buscar por título o contenido…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar posts" />
        <select className="input" value={status} onChange={(e) => set({ status: e.target.value || null })} aria-label="Filtrar por estado">
          <option value="">Todos los estados</option>
          <option value="draft">Borradores</option>
          <option value="published">Publicados</option>
          <option value="scheduled">Programados</option>
        </select>
        <select className="input" value={tag} onChange={(e) => set({ tag: e.target.value || null })} aria-label="Filtrar por etiqueta">
          <option value="">Todas las etiquetas</option>
          {tags.data?.items.map((t) => (
            <option key={t.id} value={t.slug}>
              {t.name}
            </option>
          ))}
        </select>
      </div>

      {selected.size > 0 && (
        <div className="bulkbar" role="region" aria-label="Acciones masivas">
          <span>{selected.size} seleccionados</span>
          <button className="btn btn-sm" onClick={() => bulk("publish")}>Publicar</button>
          <button className="btn btn-sm" onClick={() => bulk("draft")}>Pasar a borrador</button>
          <button className="btn btn-sm btn-danger" onClick={() => bulk("delete")}>Eliminar</button>
          <button className="link-btn" onClick={() => setSelected(new Set())}>Quitar selección</button>
        </div>
      )}

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th className="col-check">
                <input type="checkbox" checked={allChecked} onChange={toggleAll} aria-label="Seleccionar todos" />
              </th>
              <SortHeader label="Título" field="title" sort={sort} order={order} onSort={onSort} />
              <th>Estado</th>
              <th>Etiquetas</th>
              <SortHeader label="Publicación" field="published_at" sort={sort} order={order} onSort={onSort} />
              <SortHeader label="Editado" field="updated_at" sort={sort} order={order} onSort={onSort} />
            </tr>
          </thead>
          {list.isPending ? (
            <TableSkeleton cols={COLS} />
          ) : list.isError ? (
            <EmptyRow cols={COLS}>
              <span className="form-error">{errorMessage(list.error)}</span>{" "}
              <button className="link-btn" onClick={() => list.refetch()}>Reintentar</button>
            </EmptyRow>
          ) : items.length === 0 ? (
            <EmptyRow cols={COLS}>
              {dq || status || tag ? "Ningún post coincide con los filtros." : <>Aún no hay posts. <Link to="/panel/posts/nuevo">Crea el primero</Link>.</>}
            </EmptyRow>
          ) : (
            <tbody style={{ opacity: list.isPlaceholderData ? 0.6 : 1 }}>
              {items.map((p) => (
                <tr key={p.id} className={selected.has(p.id) ? "is-selected" : undefined}>
                  <td className="col-check">
                    <input type="checkbox" checked={selected.has(p.id)} onChange={() => toggle(p.id)} aria-label={`Seleccionar ${p.title}`} />
                  </td>
                  <td>
                    <Link to={`/panel/posts/${p.id}`} className="row-title">{p.title}</Link>
                    <div className="row-actions">
                      <Link to={`/panel/posts/${p.id}`}>Editar</Link>
                      <button className="link-btn" onClick={() => duplicate.mutate(p.id)}>Duplicar</button>
                      {p.status === "published" && (
                        <a href={`/blog/${p.slug}`} target="_blank" rel="noopener">Ver</a>
                      )}
                      <button className="link-btn danger" onClick={() => remove(p)}>Eliminar</button>
                    </div>
                  </td>
                  <td><StatusBadge status={p.status as PostStatus} /></td>
                  <td className="muted">{p.tags.map((t) => t.name).join(", ") || "—"}</td>
                  <td className="muted nowrap">{formatDate(p.published_at) || "—"}</td>
                  <td className="muted nowrap">{formatDate(p.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          )}
        </table>
      </div>
      {list.data && (
        <Pager page={list.data.page} pages={list.data.pages} total={list.data.total} onChange={(n) => set({ page: String(n) }, false)} />
      )}
    </>
  );
}
