import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@libsql/client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('$env/dynamic/private', () => ({ env: {} }));

const kept = vi.hoisted(() => ({ dir: '', messages: [] as unknown[], works: true }));
vi.mock('$lib/server/localDb', async () => {
  const { error } = await import('@sveltejs/kit');
  return {
    lastingDb: (_file: string, text: string) => {
      if (!kept.dir) throw error(503, text);
      return createClient({ url: `file:${join(kept.dir, 'homenet.db')}` });
    }
  };
});
vi.mock('$lib/server/inbox', () => ({
  keepMessage: async (m: unknown) => (kept.works ? (kept.messages.push(m), 'ABC2345') : null),
  newReference: () => 'DEF6789'
}));
import { canKeepHomes, createLead, createProperty, getHomeNetStats, getPropertyByIdOrSlug, getUserFavorites, listAgents, listNews, listProperties } from '$lib/server/homenetStore';
import { clearMarketCache } from '$lib/server/markets/cache';

const ask = { name: 'Sami', email: 'sami@example.com', phone: '', message: 'Is it still free?', propertyId: 'p1', propertyTitle: 'Flat' };
let remote: (path: string, init?: RequestInit) => unknown;

beforeEach(() => {
  clearMarketCache();
  Object.assign(kept, { dir: '', messages: [], works: true });
  remote = () => undefined;
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const body = remote(new URL(url).pathname, init);
    return body === undefined ? new Response(null, { status: 404 }) : Response.json(body);
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('homenet on a server without a database', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', async () => Promise.reject(new Error('unreachable')));
  });

  it('shows no homes instead of an error', async () => {
    expect(await listProperties()).toEqual([]);
    expect(await listAgents()).toEqual([]);
    expect(await listNews()).toEqual([]);
    expect(await getPropertyByIdOrSlug('x')).toBeNull();
    expect(await getUserFavorites('sami')).toEqual([]);
    expect((await getHomeNetStats()).activeProperties).toBe(0);
    expect(await canKeepHomes()).toBe(false);
  });

  it('keeps a request with the other messages, and says so when that fails', async () => {
    expect(await createLead(ask)).toMatchObject({ id: 'ABC2345', name: 'Sami', propertyTitle: 'Flat' });
    expect(kept.messages).toEqual([expect.objectContaining({ topic: 'homenet', email: 'sami@example.com', details: { about: 'Flat', home: 'p1' } })]);
    kept.works = false;
    expect(await createLead(ask)).toBeNull();
  });
});

describe('homes of the HomeNet site', () => {
  it('leaves out the made-up examples', async () => {
    const home = (id: string, example?: boolean) => ({ id, slug: id, purpose: 'buy', price: 1, images: [], status: 'active', example });
    remote = (path) => (path === '/api/homenet/properties' ? { items: [home('real'), home('made', true), home('prop_palm_villa')] } : undefined);
    expect((await listProperties()).map((p) => p.id)).toEqual(['real']);
  });

  it('sends a name and phone number only to an address that was set', async () => {
    const posts: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      posts.push(url);
      return Response.json({ lead: { id: 'lead_1' } });
    });
    vi.stubEnv('NODE_ENV', 'production');
    expect(await createLead(ask)).toMatchObject({ id: 'ABC2345' });
    expect(posts).toEqual([]);
    vi.stubEnv('HOMENET_API_URL', 'https://homes.example');
    expect(await createLead(ask)).toEqual({ id: 'lead_1' });
    expect(posts).toEqual(['https://homes.example/api/homenet/leads']);
  });
});

describe('homenet with its own database', () => {
  let dir = '';
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'homenet-'));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('starts empty, and shows what was added', async () => {
    kept.dir = dir;
    vi.stubGlobal('fetch', async () => Promise.reject(new Error('unreachable')));
    expect(await canKeepHomes()).toBe(true);
    expect(await listProperties()).toEqual([]);
    const added = await createProperty({ title: 'Flat in Arjan', purpose: 'rent', category: 'apartment', price: 80_000, currency: 'AED', city: 'Dubai' });
    expect(added.agentId).toBeNull();
    expect((await listProperties({ purpose: 'rent' })).map((p) => p.title)).toEqual(['Flat in Arjan']);
    expect(await createLead(ask)).toMatchObject({ id: 'DEF6789', name: 'Sami', status: 'new' });
    expect(kept.messages).toEqual([]);
  });
});
