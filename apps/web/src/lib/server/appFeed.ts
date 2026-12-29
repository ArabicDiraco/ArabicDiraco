/**
 * Shapes for the iPhone app (`apps/ios`), served under /api/app. They hold only what the
 * app shows, so the pages can change without breaking installed versions: add fields
 * freely, but never rename or remove one.
 */
import type { Article, Podcast, PodcastEpisode, RadioStation } from '@arabicdiraco/sdk';
import { articleHref, articleImage, authorAvatar, authorName, categoryName, type NewsItem } from '$lib/news/articleView';
import { plainText, safeUrl } from '$lib/server/news/rss';

export interface AppStory {
  id: string;
  title: string;
  summary: string | null;
  image: string | null;
  section: string;
  /** The publisher for outside stories, the author for ours. */
  source: string;
  publishedAt: string;
  /** Who wrote it, when known. */
  author: string | null;
  authorImage: string | null;
  /** Reading time of our own stories. */
  minutes: number | null;
  breaking: boolean;
  /** Our own story: the slug to load its text with. */
  slug: string | null;
  /** Outside story: the publisher's page, where the app sends people to read it. */
  sourceUrl: string | null;
  /** Page on this website, for sharing. */
  path: string;
}

/** One date format for the app, whatever the source sent. */
export function iso(raw: string | undefined): string {
  const t = Date.parse(raw || '');
  return new Date(Number.isFinite(t) ? t : 0).toISOString();
}

export function appStory(a: NewsItem): AppStory {
  const outside = Boolean(a.externalUrl);
  const path = articleHref(a);
  return {
    id: path,
    title: a.title,
    summary: a.subheadline || a.summary || null,
    image: articleImage(a) ?? null,
    section: categoryName(a) || 'News',
    source: outside ? a.sourceName || 'News' : authorName(a),
    publishedAt: iso(a.publishedAtUtc),
    author: outside ? a.byline ?? null : authorName(a),
    authorImage: outside ? null : authorAvatar(a) ?? null,
    minutes: outside ? null : a.readingTimeMinutes ?? null,
    breaking: Boolean(a.isBreakingNews),
    slug: outside ? null : a.slug || a.id,
    sourceUrl: outside ? safeUrl(a.externalUrl!) ?? null : null,
    path
  };
}

export type AppBlock = { kind: 'heading' | 'text' | 'quote' | 'item'; text: string };

/** The article text as plain blocks, so the app can set it in its own type without a web view. */
export function articleBlocks(a: Pick<Article, 'bodyHtml' | 'bodyMarkdown' | 'content' | 'body'>): AppBlock[] {
  if (a.bodyHtml) {
    const blocks: AppBlock[] = [];
    const html = a.bodyHtml.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '');
    for (const m of html.matchAll(/<(h[1-6]|p|blockquote|li)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
      const text = plainText(m[2]);
      if (!text) continue;
      const tag = m[1].toLowerCase();
      blocks.push({ kind: tag[0] === 'h' ? 'heading' : tag === 'blockquote' ? 'quote' : tag === 'li' ? 'item' : 'text', text });
    }
    if (blocks.length) return blocks;
    const text = plainText(html);
    return text ? [{ kind: 'text', text }] : [];
  }
  return (a.bodyMarkdown || a.content || a.body || '')
    .split(/\n{2,}|\n(?=[-*] )/)
    .map((raw): AppBlock => {
      const p = raw.trim();
      const kind = /^#{1,6} /.test(p) ? 'heading' : /^> ?/.test(p) ? 'quote' : /^[-*] /.test(p) ? 'item' : 'text';
      const text = p
        .replace(/^(#{1,6} |> ?|[-*] )/, '')
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/(\*\*|__|`)/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      return { kind, text };
    })
    .filter((b) => b.text);
}

/** Our API's own audio address, only when its public https address is configured. */
function apiAudio(id: string): string | null {
  const base = (process.env.PUBLIC_ARABICDIRACO_API_URL || '').replace(/\/+$/, '');
  return safeUrl(`${base}/api/v1/episodes/${encodeURIComponent(id)}/audio`, true) ?? null;
}

export function appStation(s: RadioStation) {
  return {
    id: s.id,
    name: s.name,
    genre: s.genre || null,
    program: s.nowPlayingTrack || s.currentProgram || null,
    image: s.logoUrl || null,
    live: Boolean(s.isLive),
    streamUrl: safeUrl(s.streamUrl || '', true) ?? null
  };
}

export function appPodcast(p: Podcast) {
  return {
    id: p.id,
    slug: p.slug || p.id,
    title: p.title,
    author: p.authorName || p.creatorName || p.creator?.displayName || 'Arabic Diraco',
    summary: p.description || null,
    category: p.category || null,
    image: p.coverImageUrl || null,
    episodes: p.totalEpisodes ?? 0
  };
}

export function appEpisode(e: PodcastEpisode) {
  return {
    id: e.id,
    title: e.title,
    summary: e.description || null,
    image: e.coverImageUrl || null,
    seconds: Math.round(e.durationSeconds || 0),
    publishedAt: iso(e.publishedAtUtc),
    streamUrl: safeUrl(e.audioStreamUrl || '', true) ?? apiAudio(e.id)
  };
}

export const appHeaders = { 'cache-control': 'public, max-age=60' };
