import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { createClient, type Client } from '@libsql/client';
import { getTurso, isTursoConfigured } from './turso';

/**
 * HomeNet Real Estate backend store (SQLite locally at `.data/social.db`, or Turso in production).
 * Shared by the HomeNet web app (`/homenet`), the Admin CMS (`apps/admin`), and the Flutter mobile app (`apps/homenet-mobile`).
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

let localClient: Client | null = null;
let readyPromise: Promise<void> | null = null;

function dbClient(): Client {
  if (isTursoConfigured()) return getTurso();
  if (localClient) return localClient;
  const dbPath = resolve(process.cwd(), '.data', 'social.db');
  mkdirSync(dirname(dbPath), { recursive: true });
  localClient = createClient({ url: `file:${dbPath}` });
  return localClient;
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

const SEED_AGENTS: Omit<HomeNetAgent, 'createdAt' | 'listingsCount'>[] = [
  {
    id: 'agt_layla',
    name: 'Layla Al-Mansoor',
    agency: 'HomeNet Prime Dubai',
    role: 'Senior Luxury Advisor',
    phone: '+971 50 412 8890',
    email: 'layla@homenet.diraco.com',
    city: 'Dubai',
    bio: 'Waterfront villas, Palm Jumeirah residences, and investment-grade off-plan portfolios.',
    avatarUrl: '/homenet/images/person2.jpeg',
    rating: 4.9,
    verified: true
  },
  {
    id: 'agt_tariq',
    name: 'Tariq Al-Harbi',
    agency: 'HomeNet Capital Riyadh',
    role: 'Commercial & Residential Director',
    phone: '+966 55 890 3412',
    email: 'tariq@homenet.diraco.com',
    city: 'Riyadh',
    bio: 'Grade-A commercial offices in KAFD and modern family compounds across northern Riyadh.',
    avatarUrl: '/homenet/images/person1.jpg',
    rating: 4.8,
    verified: true
  },
  {
    id: 'agt_nadia',
    name: 'Nadia Haddad',
    agency: 'HomeNet Coastal Abu Dhabi',
    role: 'Private Client Specialist',
    phone: '+971 52 773 1904',
    email: 'nadia@homenet.diraco.com',
    city: 'Abu Dhabi',
    bio: 'Saadiyat Island beachfront homes and high-yield modern apartments.',
    avatarUrl: '/homenet/images/person4.jpg',
    rating: 4.9,
    verified: true
  },
  {
    id: 'agt_omar',
    name: 'Omar Farooq',
    agency: 'HomeNet International',
    role: 'Cross-Border Property Advisor',
    phone: '+44 20 7946 0821',
    email: 'omar@homenet.diraco.com',
    city: 'London',
    bio: 'Prime central London townhouses, managed rental apartments, and GCC investor services.',
    avatarUrl: '/homenet/images/person6.jpeg',
    rating: 4.7,
    verified: true
  }
];

const SEED_PROPERTIES: Omit<HomeNetProperty, 'createdAt' | 'updatedAt' | 'agent'>[] = [
  {
    id: 'prop_palm_villa',
    slug: 'palm-jumeirah-signature-waterfront-villa',
    title: 'Palm Jumeirah Signature Waterfront Villa',
    purpose: 'buy',
    category: 'villa',
    price: 4850000,
    currency: 'USD',
    pricePeriod: 'total',
    city: 'Dubai',
    neighborhood: 'Palm Jumeirah',
    address: 'Frond N, Palm Jumeirah, Dubai',
    bedrooms: 5,
    bathrooms: 6,
    kitchens: 2,
    areaSqft: 6850,
    yearBuilt: 2025,
    featured: true,
    status: 'active',
    description:
      'Architectural waterfront villa with private beach frontage, infinity pool overlooking the skyline, floor-to-ceiling glazing, smart home automation, and bespoke Italian marble finishes throughout.',
    amenities: ['Private Beach', 'Infinity Pool', 'Smart Home', 'Private Garage', 'Sea View', '24/7 Security'],
    images: ['/homenet/images/house.jpg', '/homenet/images/carousal1.jpg', '/homenet/images/decor.jpg', '/homenet/images/room1.jpg'],
    agentId: 'agt_layla',
    lat: 25.1124,
    lng: 55.139
  },
  {
    id: 'prop_saadiyat_res',
    slug: 'saadiyat-island-modern-glass-residence',
    title: 'Saadiyat Island Modern Glass Residence',
    purpose: 'buy',
    category: 'house',
    price: 2390000,
    currency: 'USD',
    pricePeriod: 'total',
    city: 'Abu Dhabi',
    neighborhood: 'Saadiyat Island',
    address: 'Cultural District, Saadiyat Island, Abu Dhabi',
    bedrooms: 4,
    bathrooms: 5,
    kitchens: 1,
    areaSqft: 4420,
    yearBuilt: 2024,
    featured: true,
    status: 'active',
    description:
      'Sun-drenched contemporary family home minutes from Louvre Abu Dhabi and white-sand beaches. Features a shaded courtyard pool, double-height living gallery, and landscaped garden.',
    amenities: ['Swimming Pool', 'Landscaped Garden', 'Maid Room', 'Covered Parking', 'Solar Ready'],
    images: ['/homenet/images/house1.jpg', '/homenet/images/house2.jpg', '/homenet/images/decor.jpg'],
    agentId: 'agt_nadia',
    lat: 24.5403,
    lng: 54.4347
  },
  {
    id: 'prop_downtown_pent',
    slug: 'downtown-skyline-duplex-apartment',
    title: 'Downtown Skyline Duplex Apartment',
    purpose: 'rent',
    category: 'apartment',
    price: 6800,
    currency: 'USD',
    pricePeriod: 'month',
    city: 'Dubai',
    neighborhood: 'Downtown Dubai',
    address: 'Boulevard Plaza Residences, Downtown Dubai',
    bedrooms: 3,
    bathrooms: 4,
    kitchens: 1,
    areaSqft: 2640,
    yearBuilt: 2023,
    featured: true,
    status: 'active',
    description:
      'High-floor duplex with uninterrupted city views, wraparound terrace, chef-grade integrated kitchen, concierge service, and direct indoor access to dining and retail.',
    amenities: ['Concierge', 'Gym & Spa', 'Balcony', 'Valet Parking', 'High-Speed Fiber'],
    images: ['/homenet/images/apartement.jpg', '/homenet/images/carousal2.jpg', '/homenet/images/room1.jpg'],
    agentId: 'agt_layla',
    lat: 25.1972,
    lng: 55.2744
  },
  {
    id: 'prop_kafd_office',
    slug: 'kafd-grade-a-executive-office-floor',
    title: 'KAFD Grade-A Executive Office Floor',
    purpose: 'rent',
    category: 'office',
    price: 14500,
    currency: 'USD',
    pricePeriod: 'month',
    city: 'Riyadh',
    neighborhood: 'KAFD',
    address: 'Tower 4, King Abdullah Financial District, Riyadh',
    bedrooms: 0,
    bathrooms: 4,
    kitchens: 1,
    areaSqft: 5200,
    yearBuilt: 2025,
    featured: true,
    status: 'active',
    description:
      'Turnkey headquarters floor in Riyadh’s premier financial hub. Includes glass boardrooms, reception lounge, dedicated server room, and 14 underground executive parking bays.',
    amenities: ['Boardrooms', '24/7 Access', 'Underground Parking', 'Fiber Backbone', 'LEED Gold'],
    images: ['/homenet/images/office1.jpg', '/homenet/images/office2.jpg', '/homenet/images/office3.jpg'],
    agentId: 'agt_tariq',
    lat: 24.7654,
    lng: 46.6416
  },
  {
    id: 'prop_kensington_town',
    slug: 'kensington-garden-square-townhouse',
    title: 'Kensington Garden Square Townhouse',
    purpose: 'buy',
    category: 'house',
    price: 3650000,
    currency: 'USD',
    pricePeriod: 'total',
    city: 'London',
    neighborhood: 'South Kensington',
    address: '18 Queens Gate Mews, London SW7',
    bedrooms: 4,
    bathrooms: 4,
    kitchens: 1,
    areaSqft: 3180,
    yearBuilt: 2022,
    featured: false,
    status: 'active',
    description:
      'Restored period facade paired with a minimalist contemporary interior, south-facing roof terrace, underfloor heating, and bespoke oak millwork moments from Hyde Park.',
    amenities: ['Roof Terrace', 'Underfloor Heating', 'Private Entry', 'Wine Cellar', 'Security System'],
    images: ['/homenet/images/house4.jpg', '/homenet/images/house5.jpg', '/homenet/images/decor.jpg'],
    agentId: 'agt_omar',
    lat: 51.4975,
    lng: -0.1788
  },
  {
    id: 'prop_riyadh_compound',
    slug: 'al-malqa-architectural-courtyard-villa',
    title: 'Al Malqa Architectural Courtyard Villa',
    purpose: 'buy',
    category: 'villa',
    price: 1420000,
    currency: 'USD',
    pricePeriod: 'total',
    city: 'Riyadh',
    neighborhood: 'Al Malqa',
    address: 'Northern Ring Corridor, Al Malqa, Riyadh',
    bedrooms: 5,
    bathrooms: 6,
    kitchens: 2,
    areaSqft: 5100,
    yearBuilt: 2025,
    featured: false,
    status: 'active',
    description:
      'Contemporary desert-modern villa crafted in limestone and warm cedar, featuring a private majlis, shaded plunge pool, and dual gourmet + prep kitchens.',
    amenities: ['Private Majlis', 'Plunge Pool', 'Smart Climate', 'Driver Suite', 'Solar Panels'],
    images: ['/homenet/images/house6.jpg', '/homenet/images/house7.jpg', '/homenet/images/carousal3.jpg'],
    agentId: 'agt_tariq',
    lat: 24.805,
    lng: 46.609
  },
  {
    id: 'prop_marina_loft',
    slug: 'dubai-marina-harbour-view-loft',
    title: 'Dubai Marina Harbour-View Loft',
    purpose: 'rent',
    category: 'apartment',
    price: 3900,
    currency: 'USD',
    pricePeriod: 'month',
    city: 'Dubai',
    neighborhood: 'Dubai Marina',
    address: 'Marina Promenade, Dubai Marina',
    bedrooms: 2,
    bathrooms: 3,
    kitchens: 1,
    areaSqft: 1680,
    yearBuilt: 2023,
    featured: false,
    status: 'active',
    description:
      'Bright corner residence with panoramic yacht harbour views, open-plan living, walk-in closets, and immediate access to the marina promenade and tram.',
    amenities: ['Marina View', 'Pool & Gym', 'Furnished', 'Covered Parking', 'Pet Friendly'],
    images: ['/homenet/images/la_height.jpg', '/homenet/images/room1.jpg', '/homenet/images/apartement.jpg'],
    agentId: 'agt_layla',
    lat: 25.0772,
    lng: 55.1342
  },
  {
    id: 'prop_yas_family',
    slug: 'yas-acres-golf-course-family-home',
    title: 'Yas Acres Golf-Course Family Home',
    purpose: 'rent',
    category: 'house',
    price: 4950,
    currency: 'USD',
    pricePeriod: 'month',
    city: 'Abu Dhabi',
    neighborhood: 'Yas Island',
    address: 'Fairway Drive, Yas Acres, Abu Dhabi',
    bedrooms: 4,
    bathrooms: 4,
    kitchens: 1,
    areaSqft: 3450,
    yearBuilt: 2024,
    featured: false,
    status: 'active',
    description:
      'Corner family villa overlooking the championship golf greens with generous shaded patio, community beach club access, and international schools nearby.',
    amenities: ['Golf View', 'Community Pool', 'Garden', 'Maid Room', 'Kids Play Area'],
    images: ['/homenet/images/house8.jpg', '/homenet/images/house9.jpg', '/homenet/images/house3.jpg'],
    agentId: 'agt_nadia',
    lat: 24.5015,
    lng: 54.6025
  },
  {
    id: 'prop_difc_studio',
    slug: 'difc-boutique-investment-suite-office',
    title: 'DIFC Boutique Investment Office Suite',
    purpose: 'buy',
    category: 'office',
    price: 1950000,
    currency: 'USD',
    pricePeriod: 'total',
    city: 'Dubai',
    neighborhood: 'DIFC',
    address: 'Gate Village District, DIFC, Dubai',
    bedrooms: 0,
    bathrooms: 2,
    kitchens: 1,
    areaSqft: 2450,
    yearBuilt: 2024,
    featured: false,
    status: 'active',
    description:
      'Freehold commercial suite tailored for family offices, fintech founders, or wealth advisors in the heart of DIFC with panoramic skyline glazing.',
    amenities: ['Freehold DIFC', 'Executive Lounge', 'Valet Parking', 'High-Speed Fiber', 'Security'],
    images: ['/homenet/images/office3.jpg', '/homenet/images/office4.jpeg', '/homenet/images/office5.jpg'],
    agentId: 'agt_layla',
    lat: 25.2119,
    lng: 55.2804
  }
];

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
          currency TEXT NOT NULL DEFAULT 'USD',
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

      const agentCountRes = await db.execute('SELECT COUNT(*) AS n FROM homenet_agents');
      const agentCount = Number((agentCountRes.rows[0] as unknown as Record<string, unknown>)?.n ?? 0);
      const now = new Date().toISOString();

      if (agentCount === 0) {
        for (const a of SEED_AGENTS) {
          await db.execute({
            sql: `INSERT OR IGNORE INTO homenet_agents
                  (id, name, agency, role, phone, email, city, bio, avatar_url, rating, verified, created_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            args: [a.id, a.name, a.agency, a.role, a.phone, a.email, a.city, a.bio, a.avatarUrl, a.rating, a.verified ? 1 : 0, now]
          });
        }
      }

      const propCountRes = await db.execute('SELECT COUNT(*) AS n FROM homenet_properties');
      const propCount = Number((propCountRes.rows[0] as unknown as Record<string, unknown>)?.n ?? 0);
      if (propCount === 0) {
        for (let i = 0; i < SEED_PROPERTIES.length; i++) {
          const p = SEED_PROPERTIES[i];
          const ts = new Date(Date.now() - i * 3600_000).toISOString();
          await db.execute({
            sql: `INSERT OR IGNORE INTO homenet_properties
                  (id, slug, title, purpose, category, price, currency, price_period, city, neighborhood, address,
                   bedrooms, bathrooms, kitchens, area_sqft, year_built, featured, status, description,
                   amenities_json, images_json, agent_id, lat, lng, created_at, updated_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            args: [
              p.id,
              p.slug,
              p.title,
              p.purpose,
              p.category,
              p.price,
              p.currency,
              p.pricePeriod,
              p.city,
              p.neighborhood,
              p.address,
              p.bedrooms,
              p.bathrooms,
              p.kitchens,
              p.areaSqft,
              p.yearBuilt,
              p.featured ? 1 : 0,
              p.status,
              p.description,
              JSON.stringify(p.amenities),
              JSON.stringify(p.images),
              p.agentId,
              p.lat,
              p.lng,
              ts,
              ts
            ]
          });
        }
      }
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
    avatarUrl: String(row.avatar_url || '/homenet/images/person1.jpg'),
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
  await ensureHomeNetSchema();
  const db = dbClient();
  const res = await db.execute(`
    SELECT a.*, (SELECT COUNT(*) FROM homenet_properties p WHERE p.agent_id = a.id AND p.status = 'active') AS listings_count
    FROM homenet_agents a
    ORDER BY a.verified DESC, a.rating DESC, a.name ASC
  `);
  return res.rows.map((r) => rowToAgent(r as unknown as Record<string, unknown>));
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
      (input.avatarUrl || '/homenet/images/person1.jpg').trim(),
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
  await ensureHomeNetSchema();
  const db = dbClient();
  const [propRes, agents] = await Promise.all([
    db.execute('SELECT * FROM homenet_properties ORDER BY featured DESC, created_at DESC'),
    listAgents()
  ]);
  const agentMap = new Map(agents.map((a) => [a.id, a]));
  let list = propRes.rows.map((r) => rowToProperty(r as unknown as Record<string, unknown>, agentMap));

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
  await ensureHomeNetSchema();
  const db = dbClient();
  const res = await db.execute({
    sql: 'SELECT * FROM homenet_properties WHERE id = ? OR slug = ? LIMIT 1',
    args: [idOrSlug, idOrSlug]
  });
  if (!res.rows[0]) return null;
  const agents = await listAgents();
  return rowToProperty(res.rows[0] as unknown as Record<string, unknown>, new Map(agents.map((a) => [a.id, a])));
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
      input.agentId || 'agt_layla',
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

export async function createLead(input: {
  propertyId?: string | null;
  propertyTitle?: string;
  agentId?: string | null;
  name: string;
  email: string;
  phone?: string;
  message?: string;
  preferredDate?: string | null;
}): Promise<HomeNetLead> {
  await ensureHomeNetSchema();
  const db = dbClient();
  const id = makeId('lead');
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
  await ensureHomeNetSchema();
  const db = dbClient();
  const res = await db.execute({
    sql: 'SELECT property_id FROM homenet_favorites WHERE user_id = ? ORDER BY created_at DESC',
    args: [userId]
  });
  return res.rows.map((r) => String((r as unknown as Record<string, unknown>).property_id));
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
  await ensureHomeNetSchema();
  const [props, agents, leads] = await Promise.all([
    listProperties({ includeAllStatuses: true }),
    listAgents(),
    listLeads()
  ]);
  const active = props.filter((p) => p.status === 'active');
  return {
    totalProperties: props.length,
    activeProperties: active.length,
    forSale: active.filter((p) => p.purpose === 'buy').length,
    forRent: active.filter((p) => p.purpose === 'rent').length,
    featuredProperties: props.filter((p) => p.featured).length,
    totalAgents: agents.length,
    totalLeads: leads.length,
    newLeads: leads.filter((l) => l.status === 'new').length,
    portfolioValue: active.filter((p) => p.purpose === 'buy').reduce((sum, p) => sum + p.price, 0)
  };
}
