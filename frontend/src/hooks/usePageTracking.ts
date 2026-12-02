import { useEffect, useMemo } from "react";
import { useLocation } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { createTracker } from "../lib/metrics";

/** Envía un PAGEVIEW al servicio de métricas en cada cambio de ruta. */
export function usePageTracking() {
  const { pathname } = useLocation();
  const { data: cfg } = useQuery({
    queryKey: ["public-config"],
    queryFn: ({ signal }) => api.config(signal),
    staleTime: Infinity,
    retry: false,
  });
  const tracker = useMemo(() => (cfg ? createTracker(cfg) : null), [cfg]);

  useEffect(() => {
    tracker?.pageview(pathname);
  }, [tracker, pathname]);
}
