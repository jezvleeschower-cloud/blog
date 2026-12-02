import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router";
import { Toaster } from "sonner";
import { useTheme } from "../../../hooks/useTheme";
import { useAuth } from "../auth/AuthProvider";
import { ConfirmProvider } from "../components/Confirm";
import { ADMIN_NAV } from "./nav";
import { QuickSearch } from "./QuickSearch";

const COLLAPSE_KEY = "blog.admin.sidebar";

export function AdminLayout() {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === "1");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => localStorage.setItem(COLLAPSE_KEY, collapsed ? "1" : "0"), [collapsed]);
  useEffect(() => setMobileOpen(false), [pathname]);

  // Ctrl/Cmd + K abre el buscador rápido desde cualquier vista del panel.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return; // ya lo manejó otro componente (p. ej. el editor)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.key === "Escape") {
        setMobileOpen(false); // cierra el menú móvil (los diálogos manejan su propio Esc)
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <ConfirmProvider>
      <div className={`admin${collapsed ? " is-collapsed" : ""}${mobileOpen ? " is-mobile-open" : ""}`}>
        <meta name="robots" content="noindex,nofollow" />
        <a className="skip-link" href="#admin-main">
          Saltar al contenido
        </a>
        <aside className="sidebar" aria-label="Panel">
          <div className="sidebar-head">
            <span className="brand-mark" aria-hidden="true">
              &gt;_
            </span>
            <span className="sidebar-label">Panel</span>
            <button
              className="btn-icon sidebar-collapse"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? "Expandir barra lateral" : "Contraer barra lateral"}
              aria-expanded={!collapsed}
            >
              {collapsed ? "»" : "«"}
            </button>
          </div>
          <button className="sidebar-search" onClick={() => setSearchOpen(true)}>
            <span aria-hidden="true">🔎</span>
            <span className="sidebar-label">Buscar…</span>
            <kbd className="sidebar-label">Ctrl K</kbd>
          </button>
          <nav>
            <ul>
              {ADMIN_NAV.map((n) => (
                <li key={n.to}>
                  <NavLink to={n.to} end={n.end} title={collapsed ? n.label : undefined}>
                    <span className="nav-icon" aria-hidden="true">
                      {n.icon}
                    </span>
                    <span className="sidebar-label">{n.label}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className="sidebar-foot">
            <a href="/" target="_blank" rel="noopener" title="Ver el blog">
              <span className="nav-icon" aria-hidden="true">↗</span>
              <span className="sidebar-label">Ver blog</span>
            </a>
          </div>
        </aside>
        <div className="sidebar-backdrop" onClick={() => setMobileOpen(false)} aria-hidden="true" />

        <div className="admin-body">
          <header className="topbar">
            <button className="btn-icon topbar-menu" onClick={() => setMobileOpen(true)} aria-label="Abrir menú">
              ☰
            </button>
            <span className="topbar-spacer" />
            <button className="btn-icon" onClick={toggle} aria-label={theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}>
              {theme === "dark" ? "☀" : "☾"}
            </button>
            <span className="muted topbar-user">{user?.email}</span>
            <button className="btn btn-sm" onClick={logout}>
              Cerrar sesión
            </button>
          </header>
          <main id="admin-main" className="admin-main" tabIndex={-1}>
            <Outlet />
          </main>
        </div>
        <QuickSearch open={searchOpen} onClose={() => setSearchOpen(false)} />
        <Toaster position="bottom-right" richColors closeButton theme={theme} />
      </div>
    </ConfirmProvider>
  );
}
