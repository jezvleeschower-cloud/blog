// Pantalla de login: validación, mensajes de error y redirección segura tras entrar.
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { AuthProvider } from "../features/admin/auth/AuthProvider";
import { LoginPage } from "../features/admin/auth/LoginPage";
import { RequireAuth } from "../features/admin/auth/RequireAuth";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function Where() {
  const loc = useLocation();
  return <p data-testid="where">{loc.pathname}</p>;
}

function renderAt(path: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <Routes>
            <Route path="/panel/login" element={<LoginPage />} />
            <Route path="/panel/*" element={<RequireAuth><Where /></RequireAuth>} />
            <Route path="*" element={<Where />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("LoginPage", () => {
  it("una ruta protegida sin sesión manda al login", async () => {
    vi.stubGlobal("fetch", vi.fn());
    renderAt("/panel/posts");
    expect(await screen.findByRole("heading", { name: "Iniciar sesión" })).toBeInTheDocument();
  });

  it("valida los campos antes de llamar al servidor", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    renderAt("/panel/login");
    await userEvent.type(screen.getByLabelText("Correo"), "no-es-correo");
    await userEvent.click(screen.getByRole("button", { name: "Entrar" }));
    expect(await screen.findByText("Correo no válido")).toBeInTheDocument();
    expect(screen.getByText("Escribe tu contraseña")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("credenciales incorrectas muestran un mensaje genérico", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json(401, { error: { code: "unauthorized", message: "x" } })));
    renderAt("/panel/login");
    await userEvent.type(screen.getByLabelText("Correo"), "admin@example.com");
    await userEvent.type(screen.getByLabelText("Contraseña"), "mala");
    await userEvent.click(screen.getByRole("button", { name: "Entrar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Correo o contraseña incorrectos.");
    expect(sessionStorage.getItem("blog.admin.rt")).toBeNull();
  });

  it("tras entrar vuelve a la ruta pedida, pero nunca a una externa", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) =>
      url === "/auth/login"
        ? json(200, { access_token: "at", refresh_token: "rt", token_type: "bearer" })
        : json(200, { id: "1", email: "admin@example.com", role: "admin" }),
    ));
    renderAt("/panel/login?next=" + encodeURIComponent("//evil.example/robar"));
    await userEvent.type(screen.getByLabelText("Correo"), "admin@example.com");
    await userEvent.type(screen.getByLabelText("Contraseña"), "una-clave-cualquiera");
    await userEvent.click(screen.getByRole("button", { name: "Entrar" }));
    expect(await screen.findByTestId("where")).toHaveTextContent(/^\/panel$/);
    expect(sessionStorage.getItem("blog.admin.rt")).toBe("rt");
  });
});
