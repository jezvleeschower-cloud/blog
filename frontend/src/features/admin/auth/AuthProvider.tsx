import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { adminApi } from "../lib/adminApi";
import { adminFetch, login as doLogin, refreshSession, session } from "../lib/session";
import type { User } from "../lib/types";

type Status = "loading" | "authenticated" | "anonymous";

interface AuthCtx {
  status: Status;
  user: User | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  setUser: (u: User) => void;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>(() => (session.hasRefresh() ? "loading" : "anonymous"));
  const [user, setUser] = useState<User | null>(null);
  const qc = useQueryClient();

  // Al recargar la página: si hay refresh token, se recupera la sesión sin pedir login otra vez.
  useEffect(() => {
    if (status !== "loading") return;
    let alive = true;
    refreshSession()
      .then((ok) => (ok ? adminApi.me() : null))
      .then((u) => {
        if (!alive) return;
        setUser(u);
        setStatus(u ? "authenticated" : "anonymous");
      })
      .catch(() => alive && setStatus("anonymous"));
    return () => {
      alive = false;
    };
  }, [status]);

  // Si la sesión caduca a mitad de uso, se vuelve al login.
  useEffect(
    () =>
      session.onExpire(() => {
        setUser(null);
        setStatus("anonymous");
        // Nada privado del panel sobrevive al cierre de sesión (manual, por caducidad o por
        // cambio de contraseña).
        qc.removeQueries({ queryKey: ["admin"] });
      }),
    [qc],
  );

  const login = useCallback(async (email: string, password: string) => {
    await doLogin(email, password);
    const u = await adminApi.me();
    setUser(u);
    setStatus("authenticated");
  }, []);

  const logout = useCallback(async () => {
    // Revoca los tokens en el servidor (todas las sesiones). Si falla la red, igual se cierra aquí.
    await adminFetch<void>("/auth/logout", { method: "POST" }).catch(() => {});
    session.clear(); // avisa a onExpire, que limpia el estado y la caché
  }, []);

  return <Ctx.Provider value={{ status, user, login, logout, setUser }}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth fuera de AuthProvider");
  return c;
}
