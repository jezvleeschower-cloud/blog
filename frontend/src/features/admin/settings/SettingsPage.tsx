import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { toast } from "sonner";
import { api } from "../../../lib/api";
import { useAuth } from "../auth/AuthProvider";
import { MediaPicker } from "../components/MediaPicker";
import { Field, PageHeader, aria, errorMessage } from "../components/ui";
import { adminApi } from "../lib/adminApi";
import { session } from "../lib/session";
import type { AllSettings, Media } from "../lib/types";
import { BuildsPanel } from "./BuildsPanel";

const TABS = [
  { id: "sitio", label: "Sitio" },
  { id: "perfil", label: "Sobre mí" },
  { id: "redes", label: "Redes" },
  { id: "seo", label: "SEO" },
  { id: "cuenta", label: "Cuenta" },
  { id: "publicar", label: "Generar sitio" },
] as const;
type TabId = (typeof TABS)[number]["id"];

export function SettingsPage() {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.find((t) => t.id === params.get("tab"))?.id ?? "sitio") as TabId;
  const settings = useQuery({ queryKey: ["admin", "settings"], queryFn: adminApi.settings.get });
  // Las imágenes guardadas (foto, og:image) se leen del endpoint público, que ya trae el objeto Media.
  const pub = useQuery({ queryKey: ["about"], queryFn: ({ signal }) => api.about(signal) });

  return (
    <>
      <PageHeader title="Ajustes" />
      <div className="tabs tabs-lg" role="tablist" aria-label="Secciones de ajustes">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setParams({ tab: t.id }, { replace: true })}>
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="tab-panel">
        {tab === "cuenta" ? (
          <AccountForms />
        ) : tab === "publicar" ? (
          <BuildsPanel />
        ) : settings.isPending || pub.isPending ? (
          <p className="muted" role="status">Cargando…</p>
        ) : settings.isError ? (
          <p className="form-error">{errorMessage(settings.error)}</p>
        ) : tab === "sitio" ? (
          <SiteForm initial={settings.data.site} />
        ) : tab === "perfil" ? (
          <AboutForm initial={settings.data.about} photo={pub.data?.about.photo ?? null} />
        ) : tab === "redes" ? (
          <SocialForm initial={settings.data.social} />
        ) : (
          <SeoForm initial={settings.data.seo} ogImage={pub.data?.seo.og_image ?? null} />
        )}
      </div>
    </>
  );
}

/** Guarda una sección de ajustes y refresca tanto el panel como el sitio público. */
function useSaveSection() {
  const qc = useQueryClient();
  return async <K extends keyof AllSettings>(section: K, body: AllSettings[K]) => {
    try {
      const saved = await adminApi.settings.put(section, body);
      // La respuesta trae solo esta sección: se mezcla con el resto de los ajustes en caché.
      qc.setQueryData<AllSettings>(["admin", "settings"], (old) => (old ? { ...old, [section]: saved } : old));
      qc.invalidateQueries({ queryKey: ["about"] });
      toast.success("Ajustes guardados");
      return true;
    } catch (e) {
      toast.error(errorMessage(e));
      return false;
    }
  };
}

const httpUrl = z.string().trim().max(500).refine((s) => !s || /^https?:\/\/\S+$/i.test(s), "Debe empezar con http:// o https://");

function SaveBar({ busy, dirty }: { busy: boolean; dirty: boolean }) {
  return (
    <div className="form-actions">
      <button className="btn btn-primary" disabled={busy || !dirty}>
        {busy ? "Guardando…" : "Guardar"}
      </button>
      {!dirty && <span className="muted small">Sin cambios</span>}
    </div>
  );
}

// ---------- Sitio ----------
const siteSchema = z.object({
  title: z.string().trim().min(1, "Obligatorio").max(100),
  tagline: z.string().max(200),
  description: z.string().max(300),
});
function SiteForm({ initial }: { initial: AllSettings["site"] }) {
  const save = useSaveSection();
  const { register, handleSubmit, reset, formState: { errors, isSubmitting, isDirty } } = useForm({ resolver: zodResolver(siteSchema), defaultValues: initial });
  return (
    <form className="card-panel form-narrow" noValidate onSubmit={handleSubmit(async (v) => { if (await save("site", v)) reset(v); })}>
      <Field id="s-title" label="Título del sitio" error={errors.title}>
        <input className="input" {...aria("s-title", errors.title)} {...register("title")} />
      </Field>
      <Field id="s-tagline" label="Lema" error={errors.tagline} hint="Aparece bajo el título del blog">
        <input className="input" maxLength={200} {...aria("s-tagline", errors.tagline)} {...register("tagline")} />
      </Field>
      <Field id="s-desc" label="Descripción" error={errors.description}>
        <textarea className="input" rows={3} maxLength={300} {...aria("s-desc", errors.description)} {...register("description")} />
      </Field>
      <SaveBar busy={isSubmitting} dirty={isDirty} />
    </form>
  );
}

// ---------- Sobre mí ----------
const aboutSchema = z.object({
  display_name: z.string().max(100),
  headline: z.string().max(200),
  bio: z.string().max(5000),
  skills: z.string().max(3000),
  contact_email: z.string().trim().refine((s) => !s || z.email().safeParse(s).success, "Correo no válido"),
  location: z.string().max(100),
  photo: z.custom<Media | null>(),
});
type AboutValues = z.infer<typeof aboutSchema>;
function AboutForm({ initial, photo }: { initial: AllSettings["about"]; photo: Media | null }) {
  const save = useSaveSection();
  const defaults: AboutValues = { ...initial, skills: initial.skills.join(", "), contact_email: initial.contact_email ?? "", photo };
  const { register, handleSubmit, reset, control, formState: { errors, isSubmitting, isDirty } } = useForm<AboutValues>({ resolver: zodResolver(aboutSchema), defaultValues: defaults });
  const onSubmit = handleSubmit(async (v) => {
    const skills = [...new Set(v.skills.split(",").map((s) => s.trim()).filter(Boolean))];
    if (skills.some((s) => s.length > 40)) return toast.error("Cada habilidad debe tener 40 caracteres o menos");
    const ok = await save("about", {
      display_name: v.display_name, headline: v.headline, bio: v.bio, skills, location: v.location,
      contact_email: v.contact_email.trim() || null, photo_media_id: v.photo?.id ?? null,
    });
    if (ok) reset(v);
  });
  return (
    <form className="card-panel form-grid" noValidate onSubmit={onSubmit}>
      <Field id="a-name" label="Nombre" error={errors.display_name}>
        <input className="input" maxLength={100} {...aria("a-name", errors.display_name)} {...register("display_name")} />
      </Field>
      <Field id="a-loc" label="Ubicación" error={errors.location}>
        <input className="input" maxLength={100} {...aria("a-loc", errors.location)} {...register("location")} />
      </Field>
      <Field id="a-head" label="Titular" error={errors.headline} className="span-2" hint="Ej. Desarrollador full-stack · Python y React">
        <input className="input" maxLength={200} {...aria("a-head", errors.headline)} {...register("headline")} />
      </Field>
      <Field id="a-bio" label="Biografía" error={errors.bio} className="span-2">
        <textarea className="input" rows={6} maxLength={5000} {...aria("a-bio", errors.bio)} {...register("bio")} />
      </Field>
      <Field id="a-skills" label="Habilidades" error={errors.skills} className="span-2" hint="Separadas por comas">
        <input className="input" {...aria("a-skills", errors.skills)} {...register("skills")} />
      </Field>
      <Field id="a-email" label="Correo de contacto (público)" error={errors.contact_email}>
        <input type="email" className="input" {...aria("a-email", errors.contact_email)} {...register("contact_email")} />
      </Field>
      <div className="field">
        <span className="label">Foto</span>
        <Controller control={control} name="photo" render={({ field }) => <MediaPicker value={field.value} onChange={field.onChange} label="Foto" />} />
      </div>
      <div className="span-2"><SaveBar busy={isSubmitting} dirty={isDirty} /></div>
    </form>
  );
}

// ---------- Redes ----------
const NETWORKS = [
  ["github", "GitHub"], ["linkedin", "LinkedIn"], ["x", "X"], ["instagram", "Instagram"], ["youtube", "YouTube"], ["website", "Sitio web"],
] as const;
const socialSchema = z.object(Object.fromEntries(NETWORKS.map(([k]) => [k, httpUrl])) as Record<(typeof NETWORKS)[number][0], typeof httpUrl>);
function SocialForm({ initial }: { initial: AllSettings["social"] }) {
  const save = useSaveSection();
  const defaults = Object.fromEntries(NETWORKS.map(([k]) => [k, initial[k] ?? ""])) as Record<(typeof NETWORKS)[number][0], string>;
  const { register, handleSubmit, reset, formState: { errors, isSubmitting, isDirty } } = useForm({ resolver: zodResolver(socialSchema), defaultValues: defaults });
  const onSubmit = handleSubmit(async (v) => {
    const body = Object.fromEntries(Object.entries(v).map(([k, s]) => [k, s.trim() || null])) as AllSettings["social"];
    if (await save("social", body)) reset(v);
  });
  return (
    <form className="card-panel form-grid" noValidate onSubmit={onSubmit}>
      {NETWORKS.map(([k, label]) => (
        <Field key={k} id={`n-${k}`} label={label} error={errors[k]}>
          <input type="url" className="input" placeholder="https://…" {...aria(`n-${k}`, errors[k])} {...register(k)} />
        </Field>
      ))}
      <div className="span-2"><SaveBar busy={isSubmitting} dirty={isDirty} /></div>
    </form>
  );
}

// ---------- SEO ----------
const seoSchema = z.object({
  default_title: z.string().max(70, "Máximo 70 caracteres"),
  default_description: z.string().max(160, "Máximo 160 caracteres"),
  indexable: z.boolean(),
  og_image: z.custom<Media | null>(),
});
type SeoValues = z.infer<typeof seoSchema>;
function SeoForm({ initial, ogImage }: { initial: AllSettings["seo"]; ogImage: Media | null }) {
  const save = useSaveSection();
  const { register, handleSubmit, reset, control, watch, formState: { errors, isSubmitting, isDirty } } = useForm<SeoValues>({
    resolver: zodResolver(seoSchema),
    defaultValues: { default_title: initial.default_title, default_description: initial.default_description, indexable: initial.indexable, og_image: ogImage },
  });
  const onSubmit = handleSubmit(async (v) => {
    if (await save("seo", { default_title: v.default_title, default_description: v.default_description, indexable: v.indexable, og_image_media_id: v.og_image?.id ?? null })) reset(v);
  });
  return (
    <form className="card-panel form-narrow" noValidate onSubmit={onSubmit}>
      <Field id="seo-t" label="Título por defecto" error={errors.default_title} hint={`${watch("default_title").length}/70`}>
        <input className="input" maxLength={70} {...aria("seo-t", errors.default_title)} {...register("default_title")} />
      </Field>
      <Field id="seo-d" label="Descripción por defecto" error={errors.default_description} hint={`${watch("default_description").length}/160`}>
        <textarea className="input" rows={3} maxLength={160} {...aria("seo-d", errors.default_description)} {...register("default_description")} />
      </Field>
      <div className="field">
        <span className="label">Imagen para redes (Open Graph)</span>
        <Controller control={control} name="og_image" render={({ field }) => <MediaPicker value={field.value} onChange={field.onChange} />} />
      </div>
      <label className="checkbox">
        <input type="checkbox" {...register("indexable")} /> Permitir que los buscadores indexen el sitio
      </label>
      <SaveBar busy={isSubmitting} dirty={isDirty} />
    </form>
  );
}

// ---------- Cuenta ----------
const profileSchema = z.object({
  email: z.email("Correo no válido"),
  current_password: z.string().min(1, "Escribe tu contraseña actual").max(128),
});
const passwordSchema = z
  .object({
    current_password: z.string().min(1, "Escribe tu contraseña actual").max(128),
    new_password: z.string().min(12, "Mínimo 12 caracteres").max(128),
    confirm: z.string(),
  })
  .refine((v) => v.new_password === v.confirm, { path: ["confirm"], message: "No coincide con la nueva contraseña" })
  .refine((v) => v.new_password !== v.current_password, { path: ["new_password"], message: "Debe ser distinta de la actual" });

function AccountForms() {
  const { user, setUser } = useAuth();
  const profile = useForm({ resolver: zodResolver(profileSchema), defaultValues: { email: user?.email ?? "", current_password: "" } });
  const pw = useForm({ resolver: zodResolver(passwordSchema), defaultValues: { current_password: "", new_password: "", confirm: "" } });

  const saveProfile = profile.handleSubmit(async (v) => {
    try {
      const u = await adminApi.settings.profile(v);
      setUser(u);
      profile.reset({ email: u.email, current_password: "" });
      toast.success("Correo actualizado");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  });
  const savePw = pw.handleSubmit(async (v) => {
    try {
      await adminApi.settings.password({ current_password: v.current_password, new_password: v.new_password });
      pw.reset();
      // El servidor cerró todas las sesiones (también esta): se vuelve al login.
      toast.success("Contraseña cambiada. Inicia sesión con la nueva.");
      session.clear();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  });

  return (
    <div className="grid-2">
      <form className="card-panel" noValidate onSubmit={saveProfile}>
        <h2 className="side-title">Correo de acceso</h2>
        <Field id="acc-email" label="Correo" error={profile.formState.errors.email}>
          <input type="email" autoComplete="username" className="input" {...aria("acc-email", profile.formState.errors.email)} {...profile.register("email")} />
        </Field>
        <Field id="acc-pw" label="Contraseña actual" error={profile.formState.errors.current_password}>
          <input type="password" autoComplete="current-password" className="input" {...aria("acc-pw", profile.formState.errors.current_password)} {...profile.register("current_password")} />
        </Field>
        <button className="btn btn-primary" disabled={profile.formState.isSubmitting}>Cambiar correo</button>
      </form>
      <form className="card-panel" noValidate onSubmit={savePw}>
        <h2 className="side-title">Contraseña</h2>
        <input type="email" autoComplete="username" value={user?.email ?? ""} readOnly hidden />
        <Field id="pw-cur" label="Contraseña actual" error={pw.formState.errors.current_password}>
          <input type="password" autoComplete="current-password" className="input" {...aria("pw-cur", pw.formState.errors.current_password)} {...pw.register("current_password")} />
        </Field>
        <Field id="pw-new" label="Nueva contraseña" error={pw.formState.errors.new_password} hint="Mínimo 12 caracteres">
          <input type="password" autoComplete="new-password" className="input" {...aria("pw-new", pw.formState.errors.new_password)} {...pw.register("new_password")} />
        </Field>
        <Field id="pw-conf" label="Repite la nueva contraseña" error={pw.formState.errors.confirm}>
          <input type="password" autoComplete="new-password" className="input" {...aria("pw-conf", pw.formState.errors.confirm)} {...pw.register("confirm")} />
        </Field>
        <button className="btn btn-primary" disabled={pw.formState.isSubmitting}>Cambiar contraseña</button>
        <p className="muted small">Al cambiarla se cierran todas las sesiones abiertas.</p>
      </form>
    </div>
  );
}
