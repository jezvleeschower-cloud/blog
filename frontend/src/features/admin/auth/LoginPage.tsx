import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Navigate, useNavigate, useSearchParams } from "react-router";
import { ApiError } from "../../../lib/api";
import { useAuth } from "./AuthProvider";

const schema = z.object({
  email: z.string().trim().min(1, "Escribe tu correo").email("Correo no válido"),
  password: z.string().min(1, "Escribe tu contraseña").max(128),
});
type Form = z.infer<typeof schema>;

/** Solo se acepta volver a una ruta interna del panel (evita redirecciones abiertas). */
function safeNext(next: string | null): string {
  return next && next.startsWith("/panel") && !next.startsWith("//") ? next : "/panel";
}

export function LoginPage() {
  const { status, login } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Form>({ resolver: zodResolver(schema) });

  if (status === "authenticated") return <Navigate to={safeNext(params.get("next"))} replace />;

  const onSubmit = handleSubmit(async ({ email, password }) => {
    setError(null);
    try {
      await login(email, password);
      navigate(safeNext(params.get("next")), { replace: true });
    } catch (e) {
      if (e instanceof ApiError && e.status === 429) setError("Demasiados intentos. Espera un minuto.");
      else if (e instanceof ApiError && e.status === 401) setError("Correo o contraseña incorrectos.");
      else setError(e instanceof ApiError ? e.message : "No se pudo iniciar sesión.");
    }
  });

  return (
    <main className="login">
      <title>Iniciar sesión · Panel</title>
      <meta name="robots" content="noindex,nofollow" />
      <form className="login-card" onSubmit={onSubmit} noValidate>
        <p className="brand">
          <span className="brand-mark" aria-hidden="true">
            &gt;_
          </span>
          Panel del blog
        </p>
        <h1>Iniciar sesión</h1>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="field">
          <label htmlFor="email">Correo</label>
          <input id="email" className="input" type="email" autoComplete="username" autoFocus {...register("email")}
            aria-invalid={!!errors.email} aria-describedby={errors.email ? "email-err" : undefined} />
          {errors.email && <p id="email-err" className="field-error">{errors.email.message}</p>}
        </div>
        <div className="field">
          <label htmlFor="password">Contraseña</label>
          <input id="password" className="input" type="password" autoComplete="current-password" {...register("password")}
            aria-invalid={!!errors.password} aria-describedby={errors.password ? "pw-err" : undefined} />
          {errors.password && <p id="pw-err" className="field-error">{errors.password.message}</p>}
        </div>
        <button className="btn btn-primary btn-block" disabled={isSubmitting}>
          {isSubmitting ? "Entrando…" : "Entrar"}
        </button>
        <p className="login-foot">
          <a href="/">← Volver al blog</a>
        </p>
      </form>
    </main>
  );
}
