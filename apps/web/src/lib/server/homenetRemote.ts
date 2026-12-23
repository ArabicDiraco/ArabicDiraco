import { env } from '$env/dynamic/private';
import { cached } from './markets/cache';
import type {
  HomeNetAgent,
  HomeNetLead,
  HomeNetNewsItem,
  HomeNetProperty,
  PropertyFilter
} from './homenetStore';

/**
 * Fetches live HomeNet real-estate data directly from the standalone HomeNet site
 * (homenet.ae in production, http://localhost:3005 in local development).
 */

function readEnv(name: string): string {
  return (env[name] || process.env[name] || '').trim();
}

export function homenetApiOrigin(): string {
  const configured = readEnv('HOMENET_API_URL') || readEnv('PUBLIC_HOMENET_URL');
  if (configured) {
    return configured.replace(/\/api\/homenet\/?$/i, '').replace(/\/+$/, '');
  }
  return process.env.NODE_ENV === 'production' ? 'https://homenet.ae' : 'http://localhost:3005';
}

export function homenetPublicOrigin(): string {
  const configured = readEnv('PUBLIC_HOMENET_URL');
  if (configured) return configured.replace(/\/+$/, '');
  return homenetApiOrigin();
}

function resolveMediaUrl(url: string | undefined | null): string {
  if (!url) return '';
  if (/^https?:\/\//i.test(url) || url.startsWith('data:')) return url;
  if (url.startsWith('/uploads/') || url.startsWith('/api/homenet/photos/') || url.startsWith('/icons/')) {
    return `${homenetPublicOrigin()}${url}`;
  }
  return url;
}

function normalizeAgent(a: HomeNetAgent): HomeNetAgent {
  return {
    ...a,
    avatarUrl: resolveMediaUrl(a.avatarUrl) || '/homenet/art/advisor-tariq.svg'
  };
}

function normalizeProperty(p: HomeNetProperty): HomeNetProperty {
  return {
    ...p,
    images: Array.isArray(p.images) ? p.images.map(resolveMediaUrl).filter(Boolean) : [],
    agent: p.agent ? normalizeAgent(p.agent) : p.agent ?? null
  };
}

function normalizeNews(n: HomeNetNewsItem): HomeNetNewsItem {
  return {
    ...n,
    imageUrl: resolveMediaUrl(n.imageUrl) || '/homenet/art/tower-downtown.svg'
  };
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T | null> {
  const origin = homenetApiOrigin();
  if (!origin) return null;
  try {
    const res = await fetch(`${origin}${path}`, {
      ...init,
      headers: {
        accept: 'application/json',
        ...(init?.headers ?? {})
      },
      signal: AbortSignal.timeout(3_000)
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/** An answer counts for a minute, and so does no answer: a page must not wait for HomeNet on every visit. */
const read = <T>(path: string) => cached<T | null>(`homenet:${path}`, 60_000, () => fetchJson<T>(path));

export async function fetchRemoteAgents(): Promise<HomeNetAgent[] | null> {
  const data = await read<{ items?: HomeNetAgent[] }>('/api/homenet/agents');
  if (!data || !Array.isArray(data.items)) return null;
  return data.items.map(normalizeAgent);
}

export async function fetchRemoteProperties(filter: PropertyFilter = {}): Promise<HomeNetProperty[] | null> {
  const params = new URLSearchParams();
  if (filter.purpose && filter.purpose !== 'all') params.set('purpose', filter.purpose);
  if (filter.category && filter.category !== 'all') params.set('category', filter.category);
  if (filter.city && filter.city !== 'all') params.set('city', filter.city);
  if (filter.q) params.set('q', filter.q);
  if (filter.minPrice != null && Number.isFinite(filter.minPrice)) params.set('minPrice', String(filter.minPrice));
  if (filter.maxPrice != null && Number.isFinite(filter.maxPrice)) params.set('maxPrice', String(filter.maxPrice));
  if (filter.minBeds != null && Number.isFinite(filter.minBeds)) params.set('minBeds', String(filter.minBeds));
  if (filter.featuredOnly) params.set('featured', '1');
  const qs = params.toString();
  const data = await read<{ items?: HomeNetProperty[] }>(`/api/homenet/properties${qs ? `?${qs}` : ''}`);
  if (!data || !Array.isArray(data.items)) return null;
  return data.items.map(normalizeProperty);
}

export async function fetchRemotePropertyById(idOrSlug: string): Promise<HomeNetProperty | null | 'not_found'> {
  const origin = homenetApiOrigin();
  if (!origin) return null;
  try {
    const res = await fetch(`${origin}/api/homenet/properties/${encodeURIComponent(idOrSlug)}`, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(3_000)
    });
    if (res.status === 404) return 'not_found';
    if (!res.ok) return null;
    const data = (await res.json()) as { property?: HomeNetProperty };
    return data?.property ? normalizeProperty(data.property) : 'not_found';
  } catch {
    return null;
  }
}

export async function fetchRemoteNews(): Promise<HomeNetNewsItem[] | null> {
  const data = await read<{ items?: HomeNetNewsItem[] }>('/api/homenet/news');
  if (!data || !Array.isArray(data.items)) return null;
  return data.items.map(normalizeNews);
}

export async function postRemoteLead(input: {
  propertyId?: string | null;
  propertyTitle?: string;
  agentId?: string | null;
  name: string;
  email: string;
  phone?: string;
  message?: string;
  preferredDate?: string | null;
}): Promise<HomeNetLead | null> {
  // Someone's name and phone number only go to an address that was set on purpose, not to the default one.
  if (process.env.NODE_ENV === 'production' && !readEnv('HOMENET_API_URL') && !readEnv('PUBLIC_HOMENET_URL')) return null;
  const data = await fetchJson<{ lead?: HomeNetLead }>('/api/homenet/leads', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input)
  });
  return data?.lead ?? null;
}
