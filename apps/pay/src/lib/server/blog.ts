import { env } from '$env/dynamic/private';

/**
 * Blog posts for Diraco Pay. They are written in the admin panel (News) and published with the
 * tag BLOG_TAG; this site only reads them from the public news API, the same one diraco.com uses.
 * No key is needed. When the API cannot be reached the blog is simply empty.
 */
export const BLOG_TAG = 'diraco-pay';
const TIMEOUT_MS = 4000;

export interface BlogPost {
  slug: string;
  title: string;
  summary: string;
  coverImageUrl: string | null;
  publishedAtUtc: string;
  readingTimeMinutes: number | null;
  authorName: string | null;
}

export interface BlogArticle extends BlogPost {
  /** HTML as the news API serves it (the API cleans it, as on diraco.com). */
  bodyHtml: string | null;
  /** Plain text when there is no HTML. */
  bodyText: string | null;
}

function apiUrl(): string {
  return (env.ARABICDIRACO_API_URL || 'http://localhost:5000').replace(/\/$/, '');
}

async function getJson<T>(path: string, fetchFn: typeof fetch): Promise<T | null> {
  try {
    const res = await fetchFn(`${apiUrl()}${path}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function toPost(a: any): BlogPost {
  return {
    slug: String(a.slug ?? a.id ?? ''),
    title: String(a.title ?? ''),
    summary: String(a.subheadline || a.summary || ''),
    coverImageUrl: a.coverImageUrl || a.heroImageUrl || null,
    publishedAtUtc: String(a.publishedAtUtc ?? ''),
    readingTimeMinutes: typeof a.readingTimeMinutes === 'number' ? a.readingTimeMinutes : null,
    authorName: a.author?.displayName || a.authorName || null
  };
}

/** Latest posts tagged for Diraco Pay, newest first. */
export async function listPosts(fetchFn: typeof fetch, pageSize = 12): Promise<BlogPost[]> {
  const data = await getJson<{ items?: unknown[] }>(
    `/api/v1/news?tag=${encodeURIComponent(BLOG_TAG)}&page=1&pageSize=${pageSize}`,
    fetchFn
  );
  return (data?.items ?? []).map(toPost).filter((p) => p.slug && p.title);
}

/** One post. Only articles that carry the Diraco Pay tag are shown here. */
export async function getPost(slug: string, fetchFn: typeof fetch): Promise<BlogArticle | null> {
  const a = await getJson<any>(`/api/v1/news/${encodeURIComponent(slug)}`, fetchFn);
  if (!a || !Array.isArray(a.tags) || !a.tags.some((t: unknown) => String(t).toLowerCase() === BLOG_TAG)) return null;
  return {
    ...toPost(a),
    bodyHtml: a.bodyHtml || null,
    bodyText: a.bodyMarkdown || a.content || null
  };
}
