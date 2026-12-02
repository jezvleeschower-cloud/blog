import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, ScrollRestoration, useLocation, useNavigate } from "react-router";
import { useSite } from "../features/site/useSite";
import { usePageTracking } from "../hooks/usePageTracking";
import { useTheme } from "../hooks/useTheme";
import { SocialLinks } from "./SocialLinks";

const NAV = [
  { to: "/", label: "Blog", end: true },
  { to: "/proyectos", label: "Proyectos" },
  { to: "/carrera", label: "Carrera" },
  { to: "/sobre-mi", label: "Sobre mí" },
];

export function Layout() {
  const { data: site } = useSite();
  const { theme, toggle } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  usePageTracking();

  // Cierra el menú móvil al navegar.
  useEffect(() => setMenuOpen(false), [pathname]);

  // Atajo "/" para abrir grep desde cualquier vista (como en muchas herramientas de terminal).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
      if (e.key === "/" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        navigate("/grep");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);

  const title = site?.site.title || "Blog";

  return (
    <>
      <a className="skip-link" href="#main">
        Saltar al contenido
      </a>
      <header className="site-header">
        <div className="container header-inner">
          <Link to="/" className="brand">
            <span className="brand-mark" aria-hidden="true">
              &gt;_
            </span>
            {title}
          </Link>
          <button
            className="btn-icon menu-toggle"
            aria-expanded={menuOpen}
            aria-controls="main-nav"
            onClick={() => setMenuOpen((o) => !o)}
          >
            <span className="sr-only">Menú</span>
            <span aria-hidden="true">☰</span>
          </button>
          <nav id="main-nav" className={`main-nav${menuOpen ? " open" : ""}`} aria-label="Principal">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end}>
                {n.label}
              </NavLink>
            ))}
            <NavLink to="/grep" className="nav-grep" title="Buscar (atajo: /)">
              <code>grep</code>
            </NavLink>
            <button
              className="btn-icon"
              onClick={toggle}
              aria-label={theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
              title={theme === "dark" ? "Modo claro" : "Modo oscuro"}
            >
              <span aria-hidden="true">{theme === "dark" ? "☀" : "☾"}</span>
            </button>
          </nav>
        </div>
      </header>

      <main id="main" className="container main" tabIndex={-1}>
        <Outlet />
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <p>
            © {new Date().getFullYear()} {site?.about.display_name || title}
            {site?.site.tagline ? ` · ${site.site.tagline}` : ""}
          </p>
          {site && <SocialLinks social={site.social} email={site.about.contact_email} />}
        </div>
      </footer>
      <ScrollRestoration />
    </>
  );
}
