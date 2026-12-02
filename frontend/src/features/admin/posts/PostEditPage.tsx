import { useEffect, useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { ApiError } from "../../../lib/api";
import { sanitizeHtml } from "../../../lib/sanitize";
import { useConfirm } from "../components/Confirm";
import { MediaPicker } from "../components/MediaPicker";
import { Field, PageHeader, StatusBadge, aria, errorMessage } from "../components/ui";
import { adminApi } from "../lib/adminApi";
import type { AdminPost, Media, PostInput } from "../lib/types";
import { PostMetricsPanel } from "./PostMetricsPanel";

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const schema = z
  .object({
    title: z.string().trim().min(1, "El título es obligatorio").max(200),
    slug: z.string().trim().max(200).refine((s) => !s || SLUG.test(s), "Solo minúsculas, números y guiones (ej. mi-primer-post)"),
    excerpt: z.string().max(500, "Máximo 500 caracteres"),
    status: z.enum(["draft", "published", "scheduled"]),
    published_at: z.string(),
    content_html: z.string().max(500_000),
    tag_ids: z.array(z.string()).max(20, "Máximo 20 etiquetas"),
    cover: z.custom<Media | null>(),
  })
  .superRefine((v, ctx) => {
    if (v.status === "scheduled") {
      if (!v.published_at) ctx.addIssue({ code: "custom", path: ["published_at"], message: "Elige la fecha de publicación" });
      else if (new Date(v.published_at) <= new Date())
        ctx.addIssue({ code: "custom", path: ["published_at"], message: "La fecha programada debe ser futura" });
    }
  });
type FormValues = z.infer<typeof schema>;

// <input type="datetime-local"> trabaja en hora local sin zona; la API usa ISO en UTC.
const toLocalInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null);

function toForm(p?: AdminPost): FormValues {
  return {
    title: p?.title ?? "",
    slug: p?.slug ?? "",
    excerpt: p?.excerpt ?? "",
    status: p?.status ?? "draft",
    published_at: toLocalInput(p?.published_at ?? null),
    content_html: p?.content_html ?? "",
    tag_ids: p?.tags.map((t) => t.id) ?? [],
    cover: p?.cover ?? null,
  };
}

function toInput(v: FormValues, content: Record<string, unknown>): PostInput {
  return {
    title: v.title.trim(),
    slug: v.slug.trim() || null,
    excerpt: v.excerpt,
    content,
    content_html: v.content_html,
    cover_media_id: v.cover?.id ?? null,
    tag_ids: v.tag_ids,
    status: v.status,
    // "published" sin fecha: el backend usa la hora actual.
    published_at: v.status === "draft" ? null : fromLocalInput(v.published_at),
  };
}

export function PostEditPage() {
  const { id } = useParams();
  const isNew = !id || id === "nuevo";
  const post = useQuery({
    queryKey: ["admin", "post", id],
    queryFn: () => adminApi.posts.get(id!),
    enabled: !isNew,
    retry: (n, e) => !(e instanceof ApiError && e.status === 404) && n < 1,
  });

  if (!isNew && post.isPending) return <p className="muted" role="status">Cargando post…</p>;
  if (!isNew && post.isError)
    return (
      <div className="panel-error" role="alert">
        <p>{post.error instanceof ApiError && post.error.status === 404 ? "Ese post no existe o fue eliminado." : errorMessage(post.error)}</p>
        <Link to="/panel/posts">← Volver a posts</Link>
      </div>
    );
  // key: al pasar de un post a otro se reinicia el formulario por completo.
  return <PostForm key={post.data?.id ?? "new"} post={post.data} />;
}

function PostForm({ post }: { post?: AdminPost }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [tab, setTab] = useState<"edit" | "preview">("edit");
  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: toForm(post) });
  const { register, handleSubmit, control, reset, formState } = form;
  const { errors, isDirty, isSubmitting } = formState;
  const [status, html, tagIds] = useWatch({ control, name: ["status", "content_html", "tag_ids"] });

  const tags = useQuery({
    queryKey: ["admin", "tags", "all"],
    queryFn: ({ signal }) => adminApi.tags.list({ page_size: 100 }, signal),
  });

  const save = useMutation({
    mutationFn: (v: FormValues) => {
      const body = toInput(v, post?.content ?? {});
      return post ? adminApi.posts.update(post.id, body) : adminApi.posts.create(body);
    },
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: ["admin", "posts"] });
      qc.setQueryData(["admin", "post", saved.id], saved);
      reset(toForm(saved));
      toast.success(post ? "Cambios guardados" : "Post creado");
      if (!post) navigate(`/panel/posts/${saved.id}`, { replace: true });
    },
    onError: (e) => {
      if (e instanceof ApiError && e.status === 409) form.setError("slug", { message: "Ya existe un post con ese slug" });
      toast.error(errorMessage(e));
    },
  });
  const onSubmit = handleSubmit((v) => save.mutateAsync(v).catch(() => {}));

  // Ctrl/Cmd + S guarda; aviso del navegador si se cierra con cambios sin guardar.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        onSubmit();
      }
    };
    const onUnload = (e: BeforeUnloadEvent) => {
      if (form.formState.isDirty) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [onSubmit, form]);

  const preview = useMemo(() => (tab === "preview" ? sanitizeHtml(html) : ""), [tab, html]);
  const words = useMemo(() => {
    const text = html.replace(/<[^>]+>/g, " ").trim();
    return text ? text.split(/\s+/).length : 0;
  }, [html]);

  async function remove() {
    if (!post) return;
    const ok = await confirm({ title: "Eliminar post", message: `¿Eliminar «${post.title}»?`, confirmLabel: "Eliminar", danger: true });
    if (!ok) return;
    try {
      await adminApi.posts.remove(post.id);
      qc.invalidateQueries({ queryKey: ["admin", "posts"] });
      reset(toForm(post)); // evita el aviso de cambios sin guardar
      toast.success("Post eliminado");
      navigate("/panel/posts");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <PageHeader
        title={post ? "Editar post" : "Nuevo post"}
        subtitle={
          post ? (
            <>
              <StatusBadge status={post.status} /> · /blog/{post.slug}
              {isDirty && <span className="dirty"> · cambios sin guardar</span>}
            </>
          ) : undefined
        }
        actions={
          <>
            <Link className="btn" to="/panel/posts">Volver</Link>
            {post && <button type="button" className="btn btn-danger" onClick={remove}>Eliminar</button>}
            <button className="btn btn-primary" disabled={isSubmitting || save.isPending} title="Ctrl+S">
              {save.isPending ? "Guardando…" : "Guardar"}
            </button>
          </>
        }
      />

      <div className="editor-layout">
        <div className="editor-main">
          <Field id="title" label="Título" error={errors.title}>
            <input className="input input-lg" {...aria("title", errors.title)} {...register("title")} maxLength={200} />
          </Field>

          <div className="tabs" role="tablist" aria-label="Contenido">
            <button type="button" role="tab" aria-selected={tab === "edit"} onClick={() => setTab("edit")}>Escribir</button>
            <button type="button" role="tab" aria-selected={tab === "preview"} onClick={() => setTab("preview")}>Vista previa</button>
            <span className="muted small tabs-meta">{words} palabras</span>
          </div>
          {tab === "edit" ? (
            <Field id="content_html" label="Contenido (HTML)" error={errors.content_html}
              hint="El editor visual llega en la fase 7. Se permite HTML básico; el servidor elimina scripts, estilos y atributos peligrosos.">
              <textarea className="input code-area" rows={18} {...aria("content_html", errors.content_html)} {...register("content_html")} spellCheck />
            </Field>
          ) : (
            <div className="preview prose" dangerouslySetInnerHTML={{ __html: preview || "<p class='muted'>Sin contenido</p>" }} />
          )}
        </div>

        <aside className="editor-side">
          <section className="card-panel">
            <h2 className="side-title">Publicación</h2>
            <Field id="status" label="Estado">
              <select className="input" {...aria("status")} {...register("status")}>
                <option value="draft">Borrador</option>
                <option value="published">Publicado</option>
                <option value="scheduled">Programado</option>
              </select>
            </Field>
            {status !== "draft" && (
              <Field id="published_at" label={status === "scheduled" ? "Publicar el" : "Fecha de publicación"} error={errors.published_at}
                hint={status === "published" ? "Vacío = ahora" : undefined}>
                <input type="datetime-local" className="input" {...aria("published_at", errors.published_at)} {...register("published_at")} />
              </Field>
            )}
          </section>

          <section className="card-panel">
            <h2 className="side-title">Datos</h2>
            <Field id="slug" label="Slug (URL)" error={errors.slug} hint="Vacío = se genera del título">
              <input className="input" {...aria("slug", errors.slug)} {...register("slug")} placeholder="mi-primer-post" />
            </Field>
            <Field id="excerpt" label="Resumen" error={errors.excerpt} hint="Se muestra en la lista y en buscadores">
              <textarea className="input" rows={3} maxLength={500} {...aria("excerpt", errors.excerpt)} {...register("excerpt")} />
            </Field>
          </section>

          <section className="card-panel">
            <h2 className="side-title">Portada</h2>
            <Controller control={control} name="cover" render={({ field }) => <MediaPicker value={field.value} onChange={field.onChange} label="Portada" />} />
          </section>

          <section className="card-panel">
            <h2 className="side-title">Etiquetas</h2>
            {tags.isPending ? (
              <p className="muted">Cargando…</p>
            ) : tags.data?.items.length ? (
              <Controller
                control={control}
                name="tag_ids"
                render={({ field }) => (
                  <div className="check-chips" role="group" aria-label="Etiquetas">
                    {tags.data.items.map((t) => {
                      const on = tagIds.includes(t.id);
                      return (
                        <label key={t.id} className={`check-chip${on ? " is-on" : ""}`}>
                          <input
                            type="checkbox"
                            checked={on}
                            onChange={() => field.onChange(on ? field.value.filter((x) => x !== t.id) : [...field.value, t.id])}
                          />
                          {t.name}
                        </label>
                      );
                    })}
                  </div>
                )}
              />
            ) : (
              <p className="muted small">
                No hay etiquetas. <Link to="/panel/etiquetas">Crear etiquetas</Link>
              </p>
            )}
            {errors.tag_ids && <p className="field-error">{errors.tag_ids.message}</p>}
          </section>

          {post && post.status !== "draft" && <PostMetricsPanel postId={post.id} />}
        </aside>
      </div>
    </form>
  );
}
