import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider, createBrowserRouter } from "react-router";
import { Layout } from "./components/Layout";
import { AboutPage } from "./features/about/AboutPage";
import { BlogListPage } from "./features/blog/BlogListPage";
import { PostPage } from "./features/blog/PostPage";
import { CareerPage } from "./features/career/CareerPage";
import { GrepPage } from "./features/grep/GrepPage";
import { ProjectsPage } from "./features/projects/ProjectsPage";
import { NotFoundPage, RouteErrorPage } from "./pages/NotFoundPage";
import "./styles/global.css";
import "./styles/highlight.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 60_000, refetchOnWindowFocus: false, retry: 1 },
  },
});

const router = createBrowserRouter([
  {
    // Panel de administración: módulo aparte cargado bajo demanda.
    path: "/panel/*",
    lazy: async () => ({ Component: (await import("./features/admin/AdminApp")).default }),
    errorElement: <RouteErrorPage />,
  },
  {
    element: <Layout />,
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, element: <BlogListPage /> },
      { path: "blog/:slug", element: <PostPage /> },
      { path: "proyectos", element: <ProjectsPage /> },
      { path: "carrera", element: <CareerPage /> },
      { path: "sobre-mi", element: <AboutPage /> },
      { path: "grep", element: <GrepPage /> },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
