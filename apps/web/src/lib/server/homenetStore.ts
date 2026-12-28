import { randomBytes } from 'node:crypto';
import type { Client } from '@libsql/client';
import { keepMessage, newReference } from './inbox';
import { lastingDb } from './localDb';
import {
  fetchRemoteAgents,
  fetchRemoteNews,
  fetchRemoteProperties,
  fetchRemotePropertyById,
  postRemoteLead
} from './homenetRemote';

/**
 * The homes, advisors and requests of the HomeNet pages: from the HomeNet site when it answers (`homenetRemote.ts`), else
 * from this site's own tables (Turso, or SQLite in `.data`). A server with neither shows no homes and says so.
 */

export type PropertyPurpose = 'buy' | 'rent';
export type PropertyCategory = 'house' | 'apartment' | 'villa' | 'office' | 'plot';
export type PropertyStatus = 'active' | 'pending' | 'sold' | 'rented';
export type LeadStatus = 'new' | 'contacted' | 'scheduled' | 'closed';

export interface HomeNetAgent {
  id: string;
  name: string;
  agency: string;
  role: string;
  phone: string;
  email: string;
  city: string;
  bio: string;
  avatarUrl: string;
  rating: number;
  verified: boolean;
  listingsCount?: number;
  /** Made up to show how HomeNet works. This site leaves those out. */
  example?: boolean;
  createdAt: string;
}

export interface HomeNetProperty {
  id: string;
  slug: string;
  title: string;
  purpose: PropertyPurpose;
  category: PropertyCategory;
  price: number;
  currency: string;
  pricePeriod: 'total' | 'month' | 'year';
  city: string;
  neighborhood: string;
  address: string;
  bedrooms: number;
  bathrooms: number;
  kitchens: number;
  areaSqft: number;
  yearBuilt: number | null;
  featured: boolean;
  status: PropertyStatus;
  description: string;
  amenities: string[];
  images: string[];
  agentId: string | null;
  agent?: HomeNetAgent | null;
  lat: number | null;
  lng: number | null;
  /** Made up to show how HomeNet works. This site leaves those out. */
  example?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HomeNetLead {
  id: string;
  propertyId: string | null;
  propertyTitle: string;
  agentId: string | null;
  name: string;
  email: string;
  phone: string;
  message: string;
  preferredDate: string | null;
  status: LeadStatus;
  createdAt: string;
}

export interface HomeNetStats {
  totalProperties: number;
  activeProperties: number;
  forSale: number;
  forRent: number;
  featuredProperties: number;
  totalAgents: number;
  totalLeads: number;
  newLeads: number;
  portfolioValue: number;
}

let readyPromise: Promise<void> | null = null;

const dbClient = (): Client => lastingDb('homenet.db', 'HomeNet is not available right now. Please try again later.');

/** Whether a home added here is also shown here: not without a database, and not when the homes come from the HomeNet site. */
export async function canKeepHomes(): Promise<boolean> {
  try {
    dbClient();
  } catch {
    return false;
  }
  return !(await fetchRemoteProperties());
}

/** What `work` finds in the tables, or `none` on a server without a database. */
async function ifKept<T>(none: T, work: (db: Client) => Promise<T>): Promise<T> {
  let db: Client;
  try {
    db = dbClient();
  } catch {
    return none;
  }
  await ensureHomeNetSchema();
  return work(db);
}

function makeId(prefix: string): string {
  return `${prefix}_${randomBytes(5).toString('hex')}`;
}

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 64) || 'property'
  );
}

/** Homes, advisors and articles that earlier versions made up and put in a new database. They are never shown. */
const MADE_UP = new Set([
  ...['agt_layla', 'agt_tariq', 'agt_nadia', 'agt_omar'],
  ...['prop_palm_villa', 'prop_dubai_hills_res', 'prop_downtown_pent', 'prop_difc_floor', 'prop_emirates_hills'],
  ...['prop_jumeirah_bay', 'prop_marina_loft', 'prop_arabian_ranches', 'prop_difc_studio'],
  ...['hnn_dubai_prime', 'hnn_difc_grade_a', 'hnn_dubai_hills_guide', 'hnn_downtown_marina']
]);

const real = <T extends { id: string; example?: boolean }>(items: T[]): T[] => items.filter((i) => !i.example && !MADE_UP.has(i.id));

async function ensureHomeNetSchema(): Promise<void> {
  if (!readyPromise) {
    readyPromise = (async () => {
      const db = dbClient();
      await db.executeMultiple(`
        CREATE TABLE IF NOT EXISTS homenet_agents (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          agency TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'Property Advisor',
          phone TEXT NOT NULL DEFAULT '',
          email TEXT NOT NULL DEFAULT '',
          city TEXT NOT NULL DEFAULT '',
          bio TEXT NOT NULL DEFAULT '',
          avatar_url TEXT NOT NULL DEFAULT '',
          rating REAL NOT NULL DEFAULT 4.8,
          verified INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS homenet_properties (
          id TEXT PRIMARY KEY,
          slug TEXT NOT NULL UNIQUE,
          title TEXT NOT NULL,
          purpose TEXT NOT NULL CHECK (purpose IN ('buy', 'rent')),
          category TEXT NOT NULL CHECK (category IN ('house', 'apartment', 'villa', 'office', 'plot')),
          price REAL NOT NULL,
          currency TEXT NOT NULL DEFAULT 'AED',
          price_period TEXT NOT NULL DEFAULT 'total',
          city TEXT NOT NULL,
          neighborhood TEXT NOT NULL DEFAULT '',
          address TEXT NOT NULL DEFAULT '',
          bedrooms INTEGER NOT NULL DEFAULT 0,
          bathrooms INTEGER NOT NULL DEFAULT 0,
          kitchens INTEGER NOT NULL DEFAULT 1,
          area_sqft INTEGER NOT NULL DEFAULT 0,
          year_built INTEGER,
          featured INTEGER NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'active',
          description TEXT NOT NULL DEFAULT '',
          amenities_json TEXT NOT NULL DEFAULT '[]',
          images_json TEXT NOT NULL DEFAULT '[]',
          agent_id TEXT,
          lat REAL,
          lng REAL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_homenet_props_status ON homenet_properties (status, featured DESC, created_at DESC);

        CREATE TABLE IF NOT EXISTS homenet_leads (
          id TEXT PRIMARY KEY,
          property_id TEXT,
          property_title TEXT NOT NULL DEFAULT '',
          agent_id TEXT,
          name TEXT NOT NULL,
          email TEXT NOT NULL,
          phone TEXT NOT NULL DEFAULT '',
          message TEXT NOT NULL DEFAULT '',
          preferred_date TEXT,
          status TEXT NOT NULL DEFAULT 'new',
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_homenet_leads_created ON homenet_leads (created_at DESC);

        CREATE TABLE IF NOT EXISTS homenet_favorites (
          user_id TEXT NOT NULL,
          property_id TEXT NOT NULL,
          created_at TEXT NOT NULL,
          PRIMARY KEY (user_id, property_id)
        );
      `);

      await db.execute(`
        CREATE TABLE IF NOT EXISTS homenet_saved_searches (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          label TEXT NOT NULL,
          purpose TEXT NOT NULL DEFAULT 'all',
          category TEXT NOT NULL DEFAULT 'all',
          city TEXT NOT NULL DEFAULT '',
          query TEXT NOT NULL DEFAULT '',
          min_beds INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
        )
      `);

      await db.execute(`
        CREATE TABLE IF NOT EXISTS homenet_news (
          id TEXT PRIMARY KEY,
          slug TEXT UNIQUE NOT NULL,
          title TEXT NOT NULL,
          category TEXT NOT NULL DEFAULT 'Market Insights',
          summary TEXT NOT NULL DEFAULT '',
          body TEXT NOT NULL DEFAULT '',
          image_url TEXT NOT NULL DEFAULT '/homenet/images/carousal1.jpg',
          author TEXT NOT NULL DEFAULT 'HomeNet Research Desk',
          published_at TEXT NOT NULL
        )
      `);
    })().catch((err) => {
      readyPromise = null;
      throw err;
    });
  }
  await readyPromise;
}

function parseJsonArray(raw: unknown): string[] {
  if (typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((x) => String(x)).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function rowToAgent(row: Record<string, unknown>): HomeNetAgent {
  return {
    id: String(row.id),
    name: String(row.name),
    agency: String(row.agency),
    role: String(row.role || 'Property Advisor'),
    phone: String(row.phone || ''),
    email: String(row.email || ''),
    city: String(row.city || ''),
    bio: String(row.bio || ''),
    avatarUrl: String(row.avatar_url || '/homenet/art/advisor-tariq.svg'),
    rating: Number(row.rating ?? 4.8),
    verified: Boolean(row.verified),
    listingsCount: row.listings_count != null ? Number(row.listings_count) : undefined,
    createdAt: String(row.created_at)
  };
}

function rowToProperty(row: Record<string, unknown>, agentMap?: Map<string, HomeNetAgent>): HomeNetProperty {
  const agentId = row.agent_id ? String(row.agent_id) : null;
  const images = parseJsonArray(row.images_json);
  return {
    id: String(row.id),
    slug: String(row.slug),
    title: String(row.title),
    purpose: row.purpose === 'rent' ? 'rent' : 'buy',
    category: (['house', 'apartment', 'villa', 'office', 'plot'].includes(String(row.category))
      ? String(row.category)
      : 'house') as PropertyCategory,
    price: Number(row.price ?? 0),
    currency: String(row.currency || 'USD'),
    pricePeriod: (row.price_period === 'month' || row.price_period === 'year' ? row.price_period : 'total') as
      | 'total'
      | 'month'
      | 'year',
    city: String(row.city || ''),
    neighborhood: String(row.neighborhood || ''),
    address: String(row.address || ''),
    bedrooms: Number(row.bedrooms ?? 0),
    bathrooms: Number(row.bathrooms ?? 0),
    kitchens: Number(row.kitchens ?? 1),
    areaSqft: Number(row.area_sqft ?? 0),
    yearBuilt: row.year_built != null ? Number(row.year_built) : null,
    featured: Boolean(row.featured),
    status: (['active', 'pending', 'sold', 'rented'].includes(String(row.status))
      ? String(row.status)
      : 'active') as PropertyStatus,
    description: String(row.description || ''),
    amenities: parseJsonArray(row.amenities_json),
    images: images.length ? images : ['/homenet/images/house1.jpg'],
    agentId,
    agent: agentId && agentMap ? agentMap.get(agentId) ?? null : null,
    lat: row.lat != null ? Number(row.lat) : null,
    lng: row.lng != null ? Number(row.lng) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  };
}

function rowToLead(row: Record<string, unknown>): HomeNetLead {
  return {
    id: String(row.id),
    propertyId: row.property_id ? String(row.property_id) : null,
    propertyTitle: String(row.property_title || ''),
    agentId: row.agent_id ? String(row.agent_id) : null,
    name: String(row.name),
    email: String(row.email),
    phone: String(row.phone || ''),
    message: String(row.message || ''),
    preferredDate: row.preferred_date ? String(row.preferred_date) : null,
    status: (['new', 'contacted', 'scheduled', 'closed'].includes(String(row.status))
      ? String(row.status)
      : 'new') as LeadStatus,
    createdAt: String(row.created_at)
  };
}

// ---------- Agents ----------

export async function listAgents(): Promise<HomeNetAgent[]> {
  const remote = await fetchRemoteAgents();
  if (remote) return real(remote);
  return ifKept([], async (db) => {
    const res = await db.execute(`
      SELECT a.*, (SELECT COUNT(*) FROM homenet_properties p WHERE p.agent_id = a.id AND p.status = 'active') AS listings_count
      FROM homenet_agents a
      ORDER BY a.verified DESC, a.rating DESC, a.name ASC
    `);
    return real(res.rows.map((r) => rowToAgent(r as unknown as Record<string, unknown>)));
  });
}

export async function createAgent(input: {
  name: string;
  agency: string;
  role?: string;
  phone?: string;
  email?: string;
  city?: string;
  bio?: string;
  avatarUrl?: string;
  rating?: number;
  verified?: boolean;
}): Promise<HomeNetAgent> {
  await ensureHomeNetSchema();
  const db = dbClient();
  const id = makeId('agt');
  const now = new Date().toISOString();
  await db.execute({
    sql: `INSERT INTO homenet_agents
          (id, name, agency, role, phone, email, city, bio, avatar_url, rating, verified, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      id,
      input.name.trim(),
      input.agency.trim(),
      (input.role || 'Property Advisor').trim(),
      (input.phone || '').trim(),
      (input.email || '').trim(),
      (input.city || '').trim(),
      (input.bio || '').trim(),
      (input.avatarUrl || '/homenet/art/advisor-tariq.svg').trim(),
      Number.isFinite(input.rating) ? Number(input.rating) : 4.8,
      input.verified === false ? 0 : 1,
      now
    ]
  });
  const res = await db.execute({ sql: 'SELECT * FROM homenet_agents WHERE id = ?', args: [id] });
  return rowToAgent(res.rows[0] as unknown as Record<string, unknown>);
}

export async function updateAgent(
  id: string,
  patch: Partial<{ name: string; agency: string; role: string; phone: string; email: string; city: string; bio: string; avatarUrl: string; verified: boolean }>
): Promise<HomeNetAgent | null> {
  await ensureHomeNetSchema();
  const db = dbClient();
  const existing = await db.execute({ sql: 'SELECT * FROM homenet_agents WHERE id = ?', args: [id] });
  if (!existing.rows[0]) return null;
  const cur = rowToAgent(existing.rows[0] as unknown as Record<string, unknown>);
  await db.execute({
    sql: `UPDATE homenet_agents
          SET name = ?, agency = ?, role = ?, phone = ?, email = ?, city = ?, bio = ?, avatar_url = ?, verified = ?
          WHERE id = ?`,
    args: [
      patch.name?.trim() ?? cur.name,
      patch.agency?.trim() ?? cur.agency,
      patch.role?.trim() ?? cur.role,
      patch.phone?.trim() ?? cur.phone,
      patch.email?.trim() ?? cur.email,
      patch.city?.trim() ?? cur.city,
      patch.bio?.trim() ?? cur.bio,
      patch.avatarUrl?.trim() ?? cur.avatarUrl,
      patch.verified !== undefined ? (patch.verified ? 1 : 0) : cur.verified ? 1 : 0,
      id
    ]
  });
  const updated = await db.execute({ sql: 'SELECT * FROM homenet_agents WHERE id = ?', args: [id] });
  return rowToAgent(updated.rows[0] as unknown as Record<string, unknown>);
}

export async function deleteAgent(id: string): Promise<void> {
  await ensureHomeNetSchema();
  const db = dbClient();
  await db.execute({ sql: 'UPDATE homenet_properties SET agent_id = NULL WHERE agent_id = ?', args: [id] });
  await db.execute({ sql: 'DELETE FROM homenet_agents WHERE id = ?', args: [id] });
}

// ---------- Properties ----------

export interface PropertyFilter {
  purpose?: string;
  category?: string;
  city?: string;
  q?: string;
  minPrice?: number;
  maxPrice?: number;
  minBeds?: number;
  featuredOnly?: boolean;
  status?: string;
  includeAllStatuses?: boolean;
}

export async function listProperties(filter: PropertyFilter = {}): Promise<HomeNetProperty[]> {
  if (!filter.includeAllStatuses && (!filter.status || filter.status === 'active')) {
    const remote = await fetchRemoteProperties(filter);
    if (remote) return real(remote);
  }
  let list = await ifKept<HomeNetProperty[]>([], async (db) => {
    const [propRes, agents] = await Promise.all([
      db.execute('SELECT * FROM homenet_properties ORDER BY featured DESC, created_at DESC'),
      listAgents()
    ]);
    const agentMap = new Map(agents.map((a) => [a.id, a]));
    return real(propRes.rows.map((r) => rowToProperty(r as unknown as Record<string, unknown>, agentMap)));
  });

  if (!filter.includeAllStatuses) {
    const targetStatus = filter.status || 'active';
    if (targetStatus !== 'all') list = list.filter((p) => p.status === targetStatus);
  } else if (filter.status && filter.status !== 'all') {
    list = list.filter((p) => p.status === filter.status);
  }
  if (filter.purpose === 'buy' || filter.purpose === 'rent') {
    list = list.filter((p) => p.purpose === filter.purpose);
  }
  if (filter.category && ['house', 'apartment', 'villa', 'office', 'plot'].includes(filter.category)) {
    list = list.filter((p) => p.category === filter.category);
  }
  if (filter.city) {
    const c = filter.city.trim().toLowerCase();
    list = list.filter((p) => p.city.toLowerCase().includes(c));
  }
  if (filter.minPrice != null && Number.isFinite(filter.minPrice)) {
    list = list.filter((p) => p.price >= filter.minPrice!);
  }
  if (filter.maxPrice != null && Number.isFinite(filter.maxPrice)) {
    list = list.filter((p) => p.price <= filter.maxPrice!);
  }
  if (filter.minBeds != null && Number.isFinite(filter.minBeds)) {
    list = list.filter((p) => p.bedrooms >= filter.minBeds!);
  }
  if (filter.featuredOnly) {
    list = list.filter((p) => p.featured);
  }
  if (filter.q) {
    const needle = filter.q.trim().toLowerCase();
    list = list.filter((p) =>
      `${p.title} ${p.city} ${p.neighborhood} ${p.address} ${p.category} ${p.description}`.toLowerCase().includes(needle)
    );
  }
  return list;
}

export async function getPropertyByIdOrSlug(idOrSlug: string): Promise<HomeNetProperty | null> {
  const remote = await fetchRemotePropertyById(idOrSlug);
  if (remote === 'not_found') return null;
  if (remote) return real([remote])[0] ?? null;
  return ifKept(null, async (db) => {
    const res = await db.execute({
      sql: 'SELECT * FROM homenet_properties WHERE id = ? OR slug = ? LIMIT 1',
      args: [idOrSlug, idOrSlug]
    });
    if (!res.rows[0]) return null;
    const agents = await listAgents();
    const agentMap = new Map(agents.map((a) => [a.id, a]));
    return real([rowToProperty(res.rows[0] as unknown as Record<string, unknown>, agentMap)])[0] ?? null;
  });
}

export interface CreatePropertyInput {
  title: string;
  purpose: PropertyPurpose;
  category: PropertyCategory;
  price: number;
  currency?: string;
  pricePeriod?: 'total' | 'month' | 'year';
  city: string;
  neighborhood?: string;
  address?: string;
  bedrooms?: number;
  bathrooms?: number;
  kitchens?: number;
  areaSqft?: number;
  yearBuilt?: number | null;
  featured?: boolean;
  status?: PropertyStatus;
  description?: string;
  amenities?: string[];
  images?: string[];
  agentId?: string | null;
}

export async function createProperty(input: CreatePropertyInput): Promise<HomeNetProperty> {
  await ensureHomeNetSchema();
  const db = dbClient();
  const id = makeId('prop');
  const slug = `${slugify(input.title)}-${id.slice(-4)}`;
  const now = new Date().toISOString();
  const purpose: PropertyPurpose = input.purpose === 'rent' ? 'rent' : 'buy';
  const period = input.pricePeriod ?? (purpose === 'rent' ? 'month' : 'total');
  const images = (input.images ?? []).filter(Boolean);
  const defaultImg =
    input.category === 'office'
      ? '/homenet/images/office1.jpg'
      : input.category === 'apartment'
        ? '/homenet/images/apartement.jpg'
        : '/homenet/images/house1.jpg';

  await db.execute({
    sql: `INSERT INTO homenet_properties
          (id, slug, title, purpose, category, price, currency, price_period, city, neighborhood, address,
           bedrooms, bathrooms, kitchens, area_sqft, year_built, featured, status, description,
           amenities_json, images_json, agent_id, lat, lng, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)`,
    args: [
      id,
      slug,
      input.title.trim(),
      purpose,
      input.category,
      Math.max(0, Number(input.price) || 0),
      (input.currency || 'USD').toUpperCase(),
      period,
      input.city.trim(),
      (input.neighborhood || '').trim(),
      (input.address || '').trim(),
      Math.max(0, Math.round(Number(input.bedrooms ?? 0))),
      Math.max(0, Math.round(Number(input.bathrooms ?? 0))),
      Math.max(0, Math.round(Number(input.kitchens ?? 1))),
      Math.max(0, Math.round(Number(input.areaSqft ?? 0))),
      input.yearBuilt ?? null,
      input.featured ? 1 : 0,
      input.status || 'active',
      (input.description || '').trim(),
      JSON.stringify(input.amenities ?? []),
      JSON.stringify(images.length ? images : [defaultImg]),
      input.agentId || null,
      now,
      now
    ]
  });

  return (await getPropertyByIdOrSlug(id))!;
}

export async function updateProperty(
  id: string,
  patch: Partial<CreatePropertyInput>
): Promise<HomeNetProperty | null> {
  await ensureHomeNetSchema();
  const cur = await getPropertyByIdOrSlug(id);
  if (!cur) return null;
  const db = dbClient();
  const now = new Date().toISOString();
  const purpose = patch.purpose ?? cur.purpose;
  const period = patch.pricePeriod ?? (patch.purpose ? (purpose === 'rent' ? 'month' : 'total') : cur.pricePeriod);

  await db.execute({
    sql: `UPDATE homenet_properties
          SET title = ?, purpose = ?, category = ?, price = ?, currency = ?, price_period = ?,
              city = ?, neighborhood = ?, address = ?, bedrooms = ?, bathrooms = ?, kitchens = ?,
              area_sqft = ?, year_built = ?, featured = ?, status = ?, description = ?,
              amenities_json = ?, images_json = ?, agent_id = ?, updated_at = ?
          WHERE id = ?`,
    args: [
      patch.title?.trim() ?? cur.title,
      purpose,
      patch.category ?? cur.category,
      patch.price != null ? Math.max(0, Number(patch.price)) : cur.price,
      patch.currency?.toUpperCase() ?? cur.currency,
      period,
      patch.city?.trim() ?? cur.city,
      patch.neighborhood?.trim() ?? cur.neighborhood,
      patch.address?.trim() ?? cur.address,
      patch.bedrooms != null ? Math.max(0, Math.round(Number(patch.bedrooms))) : cur.bedrooms,
      patch.bathrooms != null ? Math.max(0, Math.round(Number(patch.bathrooms))) : cur.bathrooms,
      patch.kitchens != null ? Math.max(0, Math.round(Number(patch.kitchens))) : cur.kitchens,
      patch.areaSqft != null ? Math.max(0, Math.round(Number(patch.areaSqft))) : cur.areaSqft,
      patch.yearBuilt !== undefined ? patch.yearBuilt : cur.yearBuilt,
      patch.featured !== undefined ? (patch.featured ? 1 : 0) : cur.featured ? 1 : 0,
      patch.status ?? cur.status,
      patch.description?.trim() ?? cur.description,
      JSON.stringify(patch.amenities ?? cur.amenities),
      JSON.stringify(patch.images?.length ? patch.images : cur.images),
      patch.agentId !== undefined ? patch.agentId : cur.agentId,
      now,
      cur.id
    ]
  });
  return getPropertyByIdOrSlug(cur.id);
}

export async function deleteProperty(id: string): Promise<void> {
  await ensureHomeNetSchema();
  const db = dbClient();
  await db.execute({ sql: 'DELETE FROM homenet_favorites WHERE property_id = ?', args: [id] });
  await db.execute({ sql: 'DELETE FROM homenet_properties WHERE id = ?', args: [id] });
}

// ---------- Leads & Inquiries ----------

export async function listLeads(): Promise<HomeNetLead[]> {
  await ensureHomeNetSchema();
  const db = dbClient();
  const res = await db.execute('SELECT * FROM homenet_leads ORDER BY created_at DESC LIMIT 200');
  return res.rows.map((r) => rowToLead(r as unknown as Record<string, unknown>));
}

/** Keeps a request about a home. Null when it could not be kept anywhere, so the person must be told. */
export async function createLead(input: {
  propertyId?: string | null;
  propertyTitle?: string;
  agentId?: string | null;
  name: string;
  email: string;
  phone?: string;
  message?: string;
  preferredDate?: string | null;
}): Promise<HomeNetLead | null> {
  const remote = await postRemoteLead(input);
  if (remote) return remote;
  const kept = await ifKept(null, (db) => insertLead(db, input));
  if (kept) return kept;

  // No HomeNet site and no database: with the other messages of this site.
  const now = new Date().toISOString();
  const [name, email, phone, message] = [input.name, input.email, input.phone ?? '', input.message ?? ''].map((v) => v.trim());
  const details = { about: input.propertyTitle ?? '', home: input.propertyId ?? '', day: input.preferredDate ?? '' };
  const reference = await keepMessage({
    ...{ topic: 'homenet', name, email, phone, message },
    details: Object.fromEntries(Object.entries(details).filter(([, value]) => value))
  });
  if (!reference) return null;
  return {
    ...{ id: reference, name, email, phone, message, status: 'new', createdAt: now },
    propertyId: input.propertyId ?? null,
    propertyTitle: input.propertyTitle ?? '',
    agentId: input.agentId ?? null,
    preferredDate: input.preferredDate ?? null
  };
}

async function insertLead(db: Client, input: Parameters<typeof createLead>[0]): Promise<HomeNetLead> {
  const id = newReference();
  const now = new Date().toISOString();
  await db.execute({
    sql: `INSERT INTO homenet_leads
          (id, property_id, property_title, agent_id, name, email, phone, message, preferred_date, status, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?)`,
    args: [
      id,
      input.propertyId || null,
      (input.propertyTitle || '').trim(),
      input.agentId || null,
      input.name.trim(),
      input.email.trim(),
      (input.phone || '').trim(),
      (input.message || '').trim(),
      input.preferredDate || null,
      now
    ]
  });
  const res = await db.execute({ sql: 'SELECT * FROM homenet_leads WHERE id = ?', args: [id] });
  return rowToLead(res.rows[0] as unknown as Record<string, unknown>);
}

export async function updateLeadStatus(id: string, status: LeadStatus): Promise<HomeNetLead | null> {
  await ensureHomeNetSchema();
  const db = dbClient();
  await db.execute({ sql: 'UPDATE homenet_leads SET status = ? WHERE id = ?', args: [status, id] });
  const res = await db.execute({ sql: 'SELECT * FROM homenet_leads WHERE id = ?', args: [id] });
  return res.rows[0] ? rowToLead(res.rows[0] as unknown as Record<string, unknown>) : null;
}

export async function deleteLead(id: string): Promise<void> {
  await ensureHomeNetSchema();
  const db = dbClient();
  await db.execute({ sql: 'DELETE FROM homenet_leads WHERE id = ?', args: [id] });
}

// ---------- Favorites ----------

export async function getUserFavorites(userId: string): Promise<string[]> {
  return ifKept([], async (db) => {
    const res = await db.execute({
      sql: 'SELECT property_id FROM homenet_favorites WHERE user_id = ? ORDER BY created_at DESC',
      args: [userId]
    });
    return res.rows.map((r) => String((r as unknown as Record<string, unknown>).property_id));
  });
}

export async function toggleFavorite(userId: string, propertyId: string): Promise<boolean> {
  await ensureHomeNetSchema();
  const db = dbClient();
  const existing = await db.execute({
    sql: 'SELECT 1 FROM homenet_favorites WHERE user_id = ? AND property_id = ? LIMIT 1',
    args: [userId, propertyId]
  });
  if (existing.rows[0]) {
    await db.execute({
      sql: 'DELETE FROM homenet_favorites WHERE user_id = ? AND property_id = ?',
      args: [userId, propertyId]
    });
    return false;
  }
  await db.execute({
    sql: 'INSERT INTO homenet_favorites (user_id, property_id, created_at) VALUES (?, ?, ?)',
    args: [userId, propertyId, new Date().toISOString()]
  });
  return true;
}

// ---------- Stats ----------

export async function getHomeNetStats(): Promise<HomeNetStats> {
  const [props, agents] = await Promise.all([listProperties(), listAgents()]);
  const sale = props.filter((p) => p.purpose === 'buy');
  return {
    totalProperties: props.length,
    activeProperties: props.length,
    forSale: sale.length,
    forRent: props.length - sale.length,
    featuredProperties: props.filter((p) => p.featured).length,
    totalAgents: agents.length,
    // Requests are counted in Admin only.
    totalLeads: 0,
    newLeads: 0,
    portfolioValue: sale.reduce((sum, p) => sum + p.price, 0)
  };
}

// ---------- Saved Searches (OnProperty Saved Searches) ----------

export interface HomeNetSavedSearch {
  id: string;
  userId: string;
  label: string;
  purpose: string;
  category: string;
  city: string;
  query: string;
  minBeds: number;
  createdAt: string;
}

export async function listSavedSearches(userId: string): Promise<HomeNetSavedSearch[]> {
  await ensureHomeNetSchema();
  const db = dbClient();
  const res = await db.execute({
    sql: 'SELECT * FROM homenet_saved_searches WHERE user_id = ? ORDER BY created_at DESC',
    args: [userId]
  });
  return res.rows.map((r) => {
    const row = r as unknown as Record<string, unknown>;
    return {
      id: String(row.id),
      userId: String(row.user_id),
      label: String(row.label),
      purpose: String(row.purpose || 'all'),
      category: String(row.category || 'all'),
      city: String(row.city || ''),
      query: String(row.query || ''),
      minBeds: Number(row.min_beds ?? 0),
      createdAt: String(row.created_at)
    };
  });
}

export async function createSavedSearch(input: {
  userId: string;
  label: string;
  purpose?: string;
  category?: string;
  city?: string;
  query?: string;
  minBeds?: number;
}): Promise<HomeNetSavedSearch> {
  await ensureHomeNetSchema();
  const db = dbClient();
  const id = makeId('srch');
  const now = new Date().toISOString();
  await db.execute({
    sql: `INSERT INTO homenet_saved_searches (id, user_id, label, purpose, category, city, query, min_beds, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      id,
      input.userId,
      input.label.trim(),
      input.purpose || 'all',
      input.category || 'all',
      input.city || '',
      input.query || '',
      Math.max(0, Math.round(Number(input.minBeds ?? 0))),
      now
    ]
  });
  return {
    id,
    userId: input.userId,
    label: input.label.trim(),
    purpose: input.purpose || 'all',
    category: input.category || 'all',
    city: input.city || '',
    query: input.query || '',
    minBeds: Math.max(0, Math.round(Number(input.minBeds ?? 0))),
    createdAt: now
  };
}

/** Deletes the saved homes and searches of a member. */
export async function forgetHomeNetUser(userId: string): Promise<void> {
  await ensureHomeNetSchema();
  await dbClient().batch(
    [
      { sql: 'DELETE FROM homenet_favorites WHERE user_id = ?', args: [userId] },
      { sql: 'DELETE FROM homenet_saved_searches WHERE user_id = ?', args: [userId] }
    ],
    'write'
  );
}

export async function deleteSavedSearch(id: string, userId: string): Promise<void> {
  await ensureHomeNetSchema();
  const db = dbClient();
  await db.execute({ sql: 'DELETE FROM homenet_saved_searches WHERE id = ? AND user_id = ?', args: [id, userId] });
}

// ---------- Real Estate News & Blog (OnProperty News & Blog) ----------

export interface HomeNetNewsItem {
  id: string;
  slug: string;
  title: string;
  category: string;
  summary: string;
  body: string;
  imageUrl: string;
  author: string;
  example?: boolean;
  publishedAt: string;
}

function rowToNews(row: Record<string, unknown>): HomeNetNewsItem {
  return {
    id: String(row.id),
    slug: String(row.slug),
    title: String(row.title),
    category: String(row.category || 'Market Insights'),
    summary: String(row.summary || ''),
    body: String(row.body || ''),
    imageUrl: String(row.image_url || '/homenet/images/carousal1.jpg'),
    author: String(row.author || 'HomeNet Research Desk'),
    publishedAt: String(row.published_at || '')
  };
}

export async function listNews(): Promise<HomeNetNewsItem[]> {
  const remote = await fetchRemoteNews();
  if (remote) return real(remote);
  return ifKept([], async (db) => {
    const res = await db.execute('SELECT * FROM homenet_news ORDER BY published_at DESC');
    return real(res.rows.map((r) => rowToNews(r as unknown as Record<string, unknown>)));
  });
}

export async function getNewsByIdOrSlug(idOrSlug: string): Promise<HomeNetNewsItem | null> {
  await ensureHomeNetSchema();
  const db = dbClient();
  const res = await db.execute({
    sql: 'SELECT * FROM homenet_news WHERE id = ? OR slug = ? LIMIT 1',
    args: [idOrSlug, idOrSlug]
  });
  return res.rows[0] ? rowToNews(res.rows[0] as unknown as Record<string, unknown>) : null;
}

export async function createNews(input: {
  title: string;
  category?: string;
  summary?: string;
  body?: string;
  imageUrl?: string;
  author?: string;
}): Promise<HomeNetNewsItem> {
  await ensureHomeNetSchema();
  const db = dbClient();
  const id = makeId('hnn');
  const slug = `${slugify(input.title)}-${randomBytes(2).toString('hex')}`;
  const now = new Date().toISOString();
  await db.execute({
    sql: `INSERT INTO homenet_news (id, slug, title, category, summary, body, image_url, author, published_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      id,
      slug,
      input.title.trim(),
      (input.category || 'Market Insights').trim(),
      (input.summary || '').trim(),
      (input.body || '').trim(),
      (input.imageUrl || '/homenet/images/carousal1.jpg').trim(),
      (input.author || 'HomeNet Research Desk').trim(),
      now
    ]
  });
  return {
    id,
    slug,
    title: input.title.trim(),
    category: (input.category || 'Market Insights').trim(),
    summary: (input.summary || '').trim(),
    body: (input.body || '').trim(),
    imageUrl: (input.imageUrl || '/homenet/images/carousal1.jpg').trim(),
    author: (input.author || 'HomeNet Research Desk').trim(),
    publishedAt: now
  };
}

export async function deleteNews(id: string): Promise<void> {
  await ensureHomeNetSchema();
  const db = dbClient();
  await db.execute({ sql: 'DELETE FROM homenet_news WHERE id = ?', args: [id] });
}
