import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { useAuth } from "./AuthProvider";

/** Ruta protegida: sin sesión, manda al login y recuerda a dónde se quería ir. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const loc = useLocation();
  if (status === "loading")
    return (
      <div className="admin-splash" role="status">
        Comprobando sesión…
      </div>
    );
  if (status === "anonymous") {
    const next = encodeURIComponent(loc.pathname + loc.search);
    return <Navigate to={`/panel/login?next=${next}`} replace />;
  }
  return <>{children}</>;
}
