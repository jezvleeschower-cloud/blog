// Tipos del API de administración (espejo de /openapi.json).
import type { Media, Tag } from "../../../lib/types";

export type { Media, Tag };

export interface TokenPair {
  access_token: string;
  refresh_token: string;
  token_type: string;
}

export interface User {
  id: string;
  email: string;
  role: string;
}

export type PostStatus = "draft" | "published" | "scheduled";

export interface AdminPostItem {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  status: PostStatus;
  published_at: string | null;
  reading_minutes: number;
  created_at: string;
  updated_at: string;
  cover: Media | null;
  tags: Tag[];
}

export interface AdminPost extends AdminPostItem {
  content: Record<string, unknown>;
  content_html: string;
}

export interface PostInput {
  title: string;
  slug?: string | null;
  excerpt: string;
  content: Record<string, unknown>;
  content_html: string;
  cover_media_id: string | null;
  tag_ids: string[];
  status: PostStatus;
  published_at: string | null;
}

export interface TagWithCount extends Tag {
  posts_count: number;
}

export interface AdminProject {
  id: string;
  title: string;
  description: string;
  technologies: string[];
  demo_url: string | null;
  repo_url: string | null;
  image: Media | null;
  sort_order: number;
  visible: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProjectInput {
  title: string;
  description: string;
  technologies: string[];
  demo_url: string | null;
  repo_url: string | null;
  image_media_id: string | null;
  visible: boolean;
}

export type CareerType = "work" | "education" | "certification" | "achievement";

export interface AdminCareer {
  id: string;
  type: CareerType;
  organization: string;
  role: string;
  start_date: string;
  end_date: string | null;
  description: string;
  visible: boolean;
}

export type CareerInput = Omit<AdminCareer, "id">;

export interface AllSettings {
  site: { title: string; tagline: string; description: string };
  about: {
    display_name: string;
    headline: string;
    bio: string;
    skills: string[];
    contact_email: string | null;
    location: string;
    photo_media_id: string | null;
  };
  social: Record<"github" | "linkedin" | "x" | "instagram" | "youtube" | "website", string | null>;
  seo: { default_title: string; default_description: string; indexable: boolean; og_image_media_id: string | null };
}

export interface Build {
  id: string;
  kind: "post" | "section";
  ref: string;
  engine: string;
  status: string;
  generator_page_id: string | null;
  generator_build_id: string | null;
  error: string | null;
  created_at: string;
  updated_at: string;
}

export interface MetricsRow {
  key: string;
  views: number;
}

export interface MetricsPoint {
  bucket: string;
  pageviews: number;
  sessions: number;
}

export interface MetricsRange {
  start: string;
  end: string;
  granularity: "day" | "hour";
}

export interface MetricsOverview {
  range: MetricsRange;
  totals: { pageviews: number; sessions: number; unique_visitors: number };
  series: MetricsPoint[];
  top_pages: MetricsRow[];
  top_posts: { post_id: string; slug: string; title: string; views: number }[];
  referrers: MetricsRow[];
  completeness: string;
  data_until: string | null;
}

export interface PostMetrics {
  post_id: string;
  slug: string;
  path: string;
  range: MetricsRange;
  totals: MetricsOverview["totals"];
  series: MetricsPoint[];
  referrers: MetricsRow[];
  completeness: string;
  data_until: string | null;
}
