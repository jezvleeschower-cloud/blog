import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";

/** Datos globales del sitio (título, redes, SEO, perfil). Se comparten entre vistas. */
export function useSite() {
  return useQuery({
    queryKey: ["about"],
    queryFn: ({ signal }) => api.about(signal),
    staleTime: 5 * 60_000,
  });
}
