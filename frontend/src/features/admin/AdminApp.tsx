// Punto de entrada del panel. Se carga bajo demanda (import dinámico desde main.tsx), así que
// los visitantes del blog no descargan nada del panel.
import { Route, Routes } from "react-router";
import { NotFoundPage } from "../../pages/NotFoundPage";
import { AuthProvider } from "./auth/AuthProvider";
import { LoginPage } from "./auth/LoginPage";
import { RequireAuth } from "./auth/RequireAuth";
import { CareerAdminPage } from "./career/CareerAdminPage";
import { AdminLayout } from "./layout/AdminLayout";
import { MediaPage } from "./media/MediaPage";
import { MetricsPage } from "./metrics/MetricsPage";
import { PostEditPage } from "./posts/PostEditPage";
import { PostsPage } from "./posts/PostsPage";
import { ProjectsAdminPage } from "./projects/ProjectsAdminPage";
import { SettingsPage } from "./settings/SettingsPage";
import { TagsPage } from "./tags/TagsPage";
import "./admin.css";

export default function AdminApp() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="login" element={<LoginPage />} />
        <Route
          element={
            <RequireAuth>
              <AdminLayout />
            </RequireAuth>
          }
        >
          <Route index element={<MetricsPage />} />
          <Route path="posts" element={<PostsPage />} />
          <Route path="posts/:id" element={<PostEditPage />} />
          <Route path="proyectos" element={<ProjectsAdminPage />} />
          <Route path="carrera" element={<CareerAdminPage />} />
          <Route path="etiquetas" element={<TagsPage />} />
          <Route path="media" element={<MediaPage />} />
          <Route path="ajustes" element={<SettingsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </AuthProvider>
  );
}
