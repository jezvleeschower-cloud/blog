// Tipos del API público del CMS (espejo de los esquemas de /openapi.json).

export interface Media {
  id: string;
  original_name: string;
  mime: string;
  size_bytes: number;
  alt_text: string;
  created_at: string;
  url: string; // relativa: /media/...
}

export interface Tag {
  id: string;
  name: string;
  slug: string;
  color: string;
}

export interface PostListItem {
  slug: string;
  title: string;
  excerpt: string;
  published_at: string | null;
  reading_minutes: number;
  cover: Media | null;
  tags: Tag[];
}

export interface Post extends PostListItem {
  content_html: string;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  pages: number;
}

export interface Project {
  id: string;
  title: string;
  description: string;
  technologies: string[];
  demo_url: string | null;
  repo_url: string | null;
  image: Media | null;
}

export type CareerType = "work" | "education" | "certification" | "achievement";

export interface CareerEntry {
  id: string;
  type: CareerType;
  organization: string;
  role: string;
  start_date: string;
  end_date: string | null;
  description: string;
}

export interface PublicAbout {
  site: { title: string; tagline: string; description: string };
  about: {
    display_name: string;
    headline: string;
    bio: string;
    skills: string[];
    contact_email: string | null;
    location: string;
    photo: Media | null;
  };
  social: Partial<Record<"github" | "linkedin" | "x" | "instagram" | "youtube" | "website", string | null>>;
  seo: {
    default_title: string;
    default_description: string;
    indexable: boolean;
    og_image: Media | null;
  };
}

export interface SearchHit {
  kind: "post" | "project" | "career";
  ref: string;
  title: string;
  field: string;
  snippet: string;
  matches: [number, number][]; // [inicio, fin) dentro de snippet
}

export interface SearchResponse {
  query: string;
  total: number;
  sections: { posts: SearchHit[]; projects: SearchHit[]; career: SearchHit[] };
}

export interface PublicConfig {
  metrics_beacon_url: string;
  metrics_beacon_key: string;
  metrics_site: string;
}
