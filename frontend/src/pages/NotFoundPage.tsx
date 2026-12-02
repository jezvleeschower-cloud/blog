import { Link, isRouteErrorResponse, useRouteError } from "react-router";
import { Seo } from "../components/Seo";

export function NotFoundPage({ what = "página" }: { what?: string }) {
  return (
    <div className="state">
      <Seo title="No encontrado" noindex />
      <p className="code-404">404</p>
      <p className="state-title">No encontramos esa {what}</p>
      <p>
        <Link to="/">Volver al inicio</Link> o prueba con <Link to="/grep">grep</Link>.
      </p>
    </div>
  );
}

/** Error inesperado al renderizar una ruta (evita la pantalla en blanco). */
export function RouteErrorPage() {
  const err = useRouteError();
  if (isRouteErrorResponse(err) && err.status === 404) return <NotFoundPage />;
  return (
    <div className="state state-error" role="alert">
      <p className="state-title">Algo salió mal</p>
      <p>Recarga la página o vuelve al inicio.</p>
      <p>
        <a href="/">Ir al inicio</a>
      </p>
    </div>
  );
}
