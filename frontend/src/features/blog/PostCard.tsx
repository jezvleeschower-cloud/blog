import { Link } from "react-router";
import { TagChip } from "../../components/TagChip";
import { formatDate } from "../../lib/format";
import type { PostListItem } from "../../lib/types";

export function PostCard({ post }: { post: PostListItem }) {
  return (
    <article className="card post-card">
      {post.cover && (
        <Link to={`/blog/${post.slug}`} tabIndex={-1} aria-hidden="true" className="card-media">
          <img src={post.cover.url} alt="" loading="lazy" decoding="async" />
        </Link>
      )}
      <div className="card-body">
        <p className="meta">
          {post.published_at && <time dateTime={post.published_at}>{formatDate(post.published_at)}</time>}
          <span aria-hidden="true"> · </span>
          {post.reading_minutes} min de lectura
        </p>
        <h2 className="card-title">
          <Link to={`/blog/${post.slug}`}>{post.title}</Link>
        </h2>
        {post.excerpt && <p className="excerpt">{post.excerpt}</p>}
        {post.tags.length > 0 && (
          <div className="tags">
            {post.tags.map((t) => (
              <TagChip key={t.id} tag={t} />
            ))}
          </div>
        )}
      </div>
    </article>
  );
}
