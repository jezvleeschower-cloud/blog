/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// En desarrollo, Vite reenvía la API y los medios al backend: el navegador ve un solo
// origen (localhost:5173), así que no hace falta CORS ni URLs absolutas en el código.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  const target = env.API_PROXY_TARGET || "http://localhost:8080";
  const proxied = ["/public", "/media", "/auth", "/admin"];
  return {
    plugins: [react()],
    server: {
      port: 5173,
      strictPort: true,
      proxy: Object.fromEntries(proxied.map((p) => [p, { target, changeOrigin: true }])),
    },
    // El chunk del editor (TipTap + ProseMirror, ~160 KB gzip) se carga solo al editar un post.
    build: { sourcemap: false, target: "es2022", chunkSizeWarningLimit: 600 },
    test: {
      environment: "jsdom",
      setupFiles: ["./src/test/setup.ts"],
      css: false,
      restoreMocks: true,
    },
  };
});
