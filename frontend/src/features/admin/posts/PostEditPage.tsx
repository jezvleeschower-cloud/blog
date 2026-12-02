import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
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

// El editor (TipTap + resaltado) se descarga solo al abrir un post.
const RichEditor = lazy(() => import("../editor/RichEditor"));

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const schema = z
  .object({
    title: z.string().trim().min(1, "El título es obligatorio").max(200),
    slug: z.string().trim().max(200).refine((s) => !s || SLUG.test(s), "Solo minúsculas, números y guiones (ej. mi-primer-post)"),
    excerpt: z.string().max(500, "Máximo 500 caracteres"),
    status: z.enum(["draft", "published", "scheduled"]),
    published_at: z.string(),
    content: z.custom<Record<string, unknown>>(),
    content_html: z.string().max(500_000, "El contenido es demasiado largo"),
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
    content: p?.content ?? {},
    content_html: p?.content_html ?? "",
    tag_ids: p?.tags.map((t) => t.id) ?? [],
    cover: p?.cover ?? null,
  };
}

function toInput(v: FormValues): PostInput {
  return {
    title: v.title.trim(),
    slug: v.slug.trim() || null,
    excerpt: v.excerpt,
    content: v.content,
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

const AUTOSAVE_MS = 4000;
type AutoState = { kind: "idle" } | { kind: "saving" } | { kind: "saved"; at: Date } | { kind: "error"; msg: string };
const timeFmt = new Intl.DateTimeFormat("es-MX", { hour: "2-digit", minute: "2-digit" });

function PostForm({ post }: { post?: AdminPost }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [tab, setTab] = useState<"edit" | "preview">("edit");
  // Última versión guardada en el servidor (se actualiza con cada guardado, manual o automático).
  const [saved, setSaved] = useState<AdminPost | undefined>(post);
  const [auto, setAuto] = useState<AutoState>({ kind: "idle" });
  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: toForm(post) });
  const { register, handleSubmit, control, reset, formState, getValues, setValue } = form;
  const { errors, isDirty, isSubmitting } = formState;
  const [status, html, tagIds] = useWatch({ control, name: ["status", "content_html", "tag_ids"] });
  const watched = useWatch({ control });
  const savingRef = useRef(false);

  const tags = useQuery({
    queryKey: ["admin", "tags", "all"],
    queryFn: ({ signal }) => adminApi.tags.list({ page_size: 100 }, signal),
  });

  /**
   * Guarda y marca como "sin cambios" exactamente lo que se envió (keepValues): si se siguió
   * escribiendo durante la petición, esos cambios quedan pendientes para el siguiente guardado
   * y el editor no se reinicia.
   */
  const persist = useCallback(
    async (v: FormValues): Promise<AdminPost> => {
      savingRef.current = true;
      try {
        const body = toInput(v);
        const res = saved ? await adminApi.posts.update(saved.id, body) : await adminApi.posts.create(body);
        qc.invalidateQueries({ queryKey: ["admin", "posts"] });
        qc.setQueryData(["admin", "post", res.id], res);
        setSaved(res);
        reset({ ...v, slug: v.slug || res.slug }, { keepValues: true });
        if (!getValues("slug")) setValue("slug", res.slug);
        return res;
      } finally {
        savingRef.current = false;
      }
    },
    [saved, qc, reset, getValues, setValue],
  );

  const save = useMutation({
    mutationFn: persist,
    onSuccess: (res) => {
      setAuto({ kind: "saved", at: new Date() });
      toast.success(saved ? "Cambios guardados" : "Post creado");
      if (!saved) navigate(`/panel/posts/${res.id}`, { replace: true });
    },
    onError: (e) => {
      if (e instanceof ApiError && e.status === 409) form.setError("slug", { message: "Ya existe un post con ese slug" });
      toast.error(errorMessage(e));
    },
  });
  const onSubmit = handleSubmit((v) => save.mutateAsync(v).catch(() => {}));

  // Autoguardado: solo borradores ya creados (un post publicado se guarda a mano para no
  // publicar cambios a medias). Espera 4 s sin cambios y no muestra errores de validación.
  const autosaveEnabled = !!saved && saved.status === "draft" && status === "draft";
  useEffect(() => {
    if (!autosaveEnabled || !isDirty) return;
    const id = setTimeout(async () => {
      if (savingRef.current || save.isPending) return;
      const values = getValues();
      if (!schema.safeParse(values).success) return;
      setAuto({ kind: "saving" });
      try {
        await persist(values);
        setAuto({ kind: "saved", at: new Date() });
      } catch (e) {
        setAuto({ kind: "error", msg: errorMessage(e) });
      }
    }, AUTOSAVE_MS);
    return () => clearTimeout(id);
  }, [watched, autosaveEnabled, isDirty, getValues, persist, save.isPending]);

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

  const onEditorChange = useCallback(
    (json: Record<string, unknown>, h: string) => {
      setValue("content", json, { shouldDirty: true });
      setValue("content_html", h, { shouldDirty: true });
    },
    [setValue],
  );

  const saveState = (() => {
    if (save.isPending || auto.kind === "saving") return "Guardando…";
    if (auto.kind === "error") return `No se pudo autoguardar: ${auto.msg}`;
    if (isDirty) return autosaveEnabled ? "Cambios sin guardar · se guardarán solos" : "Cambios sin guardar";
    if (auto.kind === "saved") return `Guardado a las ${timeFmt.format(auto.at)}`;
    return saved ? "Sin cambios" : "";
  })();

  async function remove() {
    if (!saved) return;
    const ok = await confirm({ title: "Eliminar post", message: `¿Eliminar «${saved.title}»?`, confirmLabel: "Eliminar", danger: true });
    if (!ok) return;
    try {
      await adminApi.posts.remove(saved.id);
      qc.invalidateQueries({ queryKey: ["admin", "posts"] });
      reset(getValues()); // evita el aviso de cambios sin guardar
      toast.success("Post eliminado");
      navigate("/panel/posts");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <PageHeader
        title={saved ? "Editar post" : "Nuevo post"}
        subtitle={
          <>
            {saved && (
              <>
                <StatusBadge status={saved.status} /> · /blog/{saved.slug} ·{" "}
              </>
            )}
            <span className={isDirty || auto.kind === "error" ? "dirty" : "muted"} role="status">
              {saveState || "El autoguardado empieza después del primer guardado como borrador"}
            </span>
          </>
        }
        actions={
          <>
            <Link className="btn" to="/panel/posts">Volver</Link>
            {saved && <button type="button" className="btn btn-danger" onClick={remove}>Eliminar</button>}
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
          </div>
          {/* El editor sigue montado en la vista previa para no perder el historial de deshacer */}
          <div hidden={tab !== "edit"}>
            <Suspense fallback={<div className="editor editor-loading" role="status">Cargando editor…</div>}>
              <RichEditor initialJson={post?.content ?? null} initialHtml={post?.content_html ?? ""} onChange={onEditorChange} />
            </Suspense>
            {errors.content_html && <p className="field-error">{errors.content_html.message}</p>}
          </div>
          {tab === "preview" && (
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

          {saved && saved.status !== "draft" && <PostMetricsPanel postId={saved.id} />}
        </aside>
      </div>
    </form>
  );
}
