import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { createClient, type Client } from '@libsql/client';
import { ART, replaceTemplatePhotos } from './artwork';

/**
 * Standalone HomeNet Real Estate backend store (SQLite locally at `apps/homenet/.data/homenet.db`, or Turso in production).
 * Shared by the HomeNet website (`apps/homenet`), the Admin CMS (`apps/admin`), and the phone app (`apps/homenet/mobile`).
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
  /** Public id of the HomeNet member behind this advisor, when they have an account. */
  profileId?: string | null;
  licenceNo?: string;
  listingsCount?: number;
  createdAt: string;
  ar: ArabicTexts;
  /** Made up, see `isExample`. */
  example: boolean;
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
  /** Public id of the member who placed the listing; null for listings made in Admin. */
  ownerId?: string | null;
  lat: number | null;
  lng: number | null;
  ar: ArabicTexts;
  example: boolean;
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

export function dbClient(): Client {
  if (localClient) return localClient;
  const tursoUrl = (process.env.TURSO_DATABASE_URL || '').trim();
  const tursoToken = (process.env.TURSO_AUTH_TOKEN || '').trim();
  if (tursoUrl) {
    localClient = createClient({ url: tursoUrl, authToken: tursoToken || undefined });
    return localClient;
  }
  const dbPath = resolve(process.cwd(), '.data', 'homenet.db');
  mkdirSync(dirname(dbPath), { recursive: true });
  localClient = createClient({ url: `file:${dbPath}` });
  return localClient;
}

export function makeId(prefix: string): string {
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

const SEED_AGENTS: Omit<HomeNetAgent, 'createdAt' | 'listingsCount' | 'ar' | 'example'>[] = [
  {
    id: 'agt_layla',
    name: 'Layla Al-Mansoor',
    agency: 'HomeNet Prime Dubai',
    role: 'Senior Luxury Advisor · Palm Jumeirah',
    phone: '+971 50 412 8890',
    email: 'layla@homenet.ae',
    city: 'Dubai',
    bio: 'Waterfront villas on Palm Jumeirah, Jumeirah Bay Island residences, and investment-grade Dubai off-plan portfolios.',
    avatarUrl: '/homenet/art/advisor-layla.svg',
    rating: 4.9,
    verified: true
  },
  {
    id: 'agt_tariq',
    name: 'Tariq Al-Harbi',
    agency: 'HomeNet Commercial Dubai',
    role: 'Commercial & DIFC Director',
    phone: '+971 55 890 3412',
    email: 'tariq@homenet.ae',
    city: 'Dubai',
    bio: 'Grade-A freehold and leased office floors in DIFC, Business Bay, and Downtown Dubai.',
    avatarUrl: '/homenet/art/advisor-tariq.svg',
    rating: 4.8,
    verified: true
  },
  {
    id: 'agt_nadia',
    name: 'Nadia Haddad',
    agency: 'HomeNet Dubai Hills & Marina',
    role: 'Private Client Specialist',
    phone: '+971 52 773 1904',
    email: 'nadia@homenet.ae',
    city: 'Dubai',
    bio: 'Dubai Hills Estate family villas, Dubai Marina waterfront apartments, and UAE Golden Visa acquisitions.',
    avatarUrl: '/homenet/art/advisor-nadia.svg',
    rating: 4.9,
    verified: true
  },
  {
    id: 'agt_omar',
    name: 'Omar Farooq',
    agency: 'HomeNet Private Desk Dubai',
    role: 'Downtown & Emirates Hills Advisor',
    phone: '+971 56 340 9921',
    email: 'omar@homenet.ae',
    city: 'Dubai',
    bio: 'Burj Khalifa view penthouses, Emirates Hills estates, and turnkey executive rentals across Dubai.',
    avatarUrl: '/homenet/art/advisor-omar.svg',
    rating: 4.8,
    verified: true
  }
];

const SEED_PROPERTIES: Omit<HomeNetProperty, 'createdAt' | 'updatedAt' | 'agent' | 'ar' | 'example'>[] = [
  {
    id: 'prop_palm_villa',
    slug: 'palm-jumeirah-signature-waterfront-villa',
    title: 'Palm Jumeirah Signature Waterfront Villa',
    purpose: 'buy',
    category: 'villa',
    price: 17800000,
    currency: 'AED',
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
      'Architectural waterfront villa with private beach frontage, infinity pool overlooking the Dubai Marina skyline, floor-to-ceiling glazing, smart home automation, and bespoke Italian marble finishes throughout.',
    amenities: ['Private Beach', 'Infinity Pool', 'Smart Home', 'Private Garage', 'Sea View', '24/7 Security'],
    images: ['/homenet/images/house.jpg', '/homenet/images/carousal1.jpg', '/homenet/images/decor.jpg', '/homenet/images/room1.jpg'],
    agentId: 'agt_layla',
    lat: 25.1124,
    lng: 55.139
  },
  {
    id: 'prop_dubai_hills_res',
    slug: 'dubai-hills-estate-modern-glass-villa',
    title: 'Dubai Hills Estate Modern Glass Villa',
    purpose: 'buy',
    category: 'villa',
    price: 8950000,
    currency: 'AED',
    pricePeriod: 'total',
    city: 'Dubai',
    neighborhood: 'Dubai Hills Estate',
    address: 'Parkway Vistas, Dubai Hills Estate, Dubai',
    bedrooms: 4,
    bathrooms: 5,
    kitchens: 1,
    areaSqft: 4420,
    yearBuilt: 2024,
    featured: true,
    status: 'active',
    description:
      'Sun-drenched contemporary family villa overlooking the Dubai Hills championship golf course. Features a shaded courtyard pool, double-height living gallery, and landscaped private garden.',
    amenities: ['Golf View', 'Swimming Pool', 'Landscaped Garden', 'Maid Room', 'Covered Parking'],
    images: ['/homenet/images/house1.jpg', '/homenet/images/house2.jpg', '/homenet/images/decor.jpg'],
    agentId: 'agt_nadia',
    lat: 25.1318,
    lng: 55.2422
  },
  {
    id: 'prop_downtown_pent',
    slug: 'downtown-skyline-duplex-apartment',
    title: 'Downtown Dubai Skyline Duplex Apartment',
    purpose: 'rent',
    category: 'apartment',
    price: 320000,
    currency: 'AED',
    pricePeriod: 'year',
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
      'High-floor duplex with uninterrupted Burj Khalifa and Fountain views, wraparound terrace, chef-grade integrated kitchen, concierge service, and direct indoor access to Dubai Mall.',
    amenities: ['Burj Khalifa View', 'Concierge', 'Gym & Spa', 'Balcony', 'Valet Parking'],
    images: ['/homenet/images/apartement.jpg', '/homenet/images/carousal2.jpg', '/homenet/images/room1.jpg'],
    agentId: 'agt_omar',
    lat: 25.1972,
    lng: 55.2744
  },
  {
    id: 'prop_difc_floor',
    slug: 'difc-grade-a-executive-office-floor',
    title: 'DIFC Gate Avenue Executive Office Floor',
    purpose: 'rent',
    category: 'office',
    price: 960000,
    currency: 'AED',
    pricePeriod: 'year',
    city: 'Dubai',
    neighborhood: 'DIFC',
    address: 'Gate Avenue South, DIFC, Dubai',
    bedrooms: 0,
    bathrooms: 4,
    kitchens: 1,
    areaSqft: 5200,
    yearBuilt: 2025,
    featured: true,
    status: 'active',
    description:
      'Turnkey headquarters floor in Dubai International Financial Centre. Includes glass boardrooms, reception lounge, dedicated server room, and 14 underground executive parking bays.',
    amenities: ['Boardrooms', '24/7 Access', 'Underground Parking', 'Fiber Backbone', 'LEED Gold'],
    images: ['/homenet/images/office1.jpg', '/homenet/images/office2.jpg', '/homenet/images/office3.jpg'],
    agentId: 'agt_tariq',
    lat: 25.2119,
    lng: 55.2804
  },
  {
    id: 'prop_emirates_hills',
    slug: 'emirates-hills-garden-estate-villa',
    title: 'Emirates Hills Private Garden Estate',
    purpose: 'buy',
    category: 'house',
    price: 14500000,
    currency: 'AED',
    pricePeriod: 'total',
    city: 'Dubai',
    neighborhood: 'Emirates Hills',
    address: 'Sector E, Emirates Hills, Dubai',
    bedrooms: 5,
    bathrooms: 6,
    kitchens: 2,
    areaSqft: 6180,
    yearBuilt: 2023,
    featured: false,
    status: 'active',
    description:
      'Refined contemporary residence in Dubai’s premier gated community featuring a sunlit terrace, private cinema, landscaped gardens, and resort-style pool overlooking Address Montgomerie.',
    amenities: ['Gated Community', 'Private Pool', 'Home Cinema', 'Driver Suite', 'Security System'],
    images: ['/homenet/images/house4.jpg', '/homenet/images/house5.jpg', '/homenet/images/decor.jpg'],
    agentId: 'agt_omar',
    lat: 25.0706,
    lng: 55.1654
  },
  {
    id: 'prop_jumeirah_bay',
    slug: 'jumeirah-bay-island-courtyard-villa',
    title: 'Jumeirah Bay Island Courtyard Villa',
    purpose: 'buy',
    category: 'villa',
    price: 22400000,
    currency: 'AED',
    pricePeriod: 'total',
    city: 'Dubai',
    neighborhood: 'Jumeirah Bay Island',
    address: 'Seafront Boulevard, Jumeirah Bay Island, Dubai',
    bedrooms: 5,
    bathrooms: 6,
    kitchens: 2,
    areaSqft: 5900,
    yearBuilt: 2025,
    featured: false,
    status: 'active',
    description:
      'Contemporary coastal-modern villa crafted in limestone and warm cedar moments from Bulgari Resort Dubai, featuring a private majlis, shaded plunge pool, and dual gourmet + prep kitchens.',
    amenities: ['Private Majlis', 'Marina Access', 'Plunge Pool', 'Smart Climate', 'Solar Panels'],
    images: ['/homenet/images/house6.jpg', '/homenet/images/house7.jpg', '/homenet/images/carousal3.jpg'],
    agentId: 'agt_layla',
    lat: 25.2156,
    lng: 55.2367
  },
  {
    id: 'prop_marina_loft',
    slug: 'dubai-marina-harbour-view-loft',
    title: 'Dubai Marina Harbour-View Loft',
    purpose: 'rent',
    category: 'apartment',
    price: 185000,
    currency: 'AED',
    pricePeriod: 'year',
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
      'Bright corner residence with panoramic yacht harbour views, open-plan living, walk-in closets, and immediate access to Dubai Marina Walk and the tram.',
    amenities: ['Marina View', 'Pool & Gym', 'Furnished', 'Covered Parking', 'Pet Friendly'],
    images: ['/homenet/images/la_height.jpg', '/homenet/images/room1.jpg', '/homenet/images/apartement.jpg'],
    agentId: 'agt_nadia',
    lat: 25.0772,
    lng: 55.1342
  },
  {
    id: 'prop_arabian_ranches',
    slug: 'arabian-ranches-golf-course-family-home',
    title: 'Arabian Ranches Golf-Course Family Home',
    purpose: 'rent',
    category: 'house',
    price: 265000,
    currency: 'AED',
    pricePeriod: 'year',
    city: 'Dubai',
    neighborhood: 'Arabian Ranches',
    address: 'Fairway Drive, Arabian Ranches, Dubai',
    bedrooms: 4,
    bathrooms: 4,
    kitchens: 1,
    areaSqft: 3450,
    yearBuilt: 2024,
    featured: false,
    status: 'active',
    description:
      'Corner family villa overlooking the Arabian Ranches golf greens with generous shaded patio, community club access, and leading Dubai international schools nearby.',
    amenities: ['Golf View', 'Community Pool', 'Garden', 'Maid Room', 'Kids Play Area'],
    images: ['/homenet/images/house8.jpg', '/homenet/images/house9.jpg', '/homenet/images/house3.jpg'],
    agentId: 'agt_nadia',
    lat: 25.0558,
    lng: 55.2654
  },
  {
    id: 'prop_difc_studio',
    slug: 'difc-boutique-investment-suite-office',
    title: 'DIFC Boutique Investment Office Suite',
    purpose: 'buy',
    category: 'office',
    price: 7200000,
    currency: 'AED',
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
      'Freehold commercial suite tailored for family offices, fintech founders, or wealth advisors in the heart of DIFC with panoramic Dubai skyline glazing.',
    amenities: ['Freehold DIFC', 'Executive Lounge', 'Valet Parking', 'High-Speed Fiber', 'Security'],
    images: ['/homenet/images/office3.jpg', '/homenet/images/office4.jpeg', '/homenet/images/office5.jpg'],
    agentId: 'agt_tariq',
    lat: 25.2119,
    lng: 55.2804
  }
];

/** Adds a column to a table made by an earlier version. */
const EXAMPLE_IDS = new Set([
  ...SEED_AGENTS.map((a) => a.id),
  ...SEED_PROPERTIES.map((p) => p.id),
  'hnn_dubai_prime',
  'hnn_difc_grade_a',
  'hnn_dubai_hills_guide',
  'hnn_downtown_marina'
]);

async function addColumn(db: Client, table: string, column: string, type: string): Promise<void> {
  const info = await db.execute(`PRAGMA table_info(${table})`);
  if (info.rows.some((r) => String((r as unknown as Record<string, unknown>).name) === column)) return;
  await db.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
}

export async function ensureHomeNetSchema(): Promise<void> {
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

      await addColumn(db, 'homenet_agents', 'profile_id', 'TEXT');
      await addColumn(db, 'homenet_agents', 'licence_no', "TEXT NOT NULL DEFAULT ''");
      await addColumn(db, 'homenet_properties', 'owner_id', 'TEXT');
      // Arabic written in Admin, as JSON: { title: '…', description: '…' }.
      await addColumn(db, 'homenet_properties', 'ar_json', "TEXT NOT NULL DEFAULT '{}'");
      await addColumn(db, 'homenet_agents', 'ar_json', "TEXT NOT NULL DEFAULT '{}'");
      await db.execute(`
        CREATE TABLE IF NOT EXISTS homenet_settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
      `);
      await db.executeMultiple(`
        CREATE TABLE IF NOT EXISTS homenet_profiles (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL UNIQUE,
          kind TEXT NOT NULL DEFAULT 'buyer',
          display_name TEXT NOT NULL,
          bio TEXT NOT NULL DEFAULT '',
          phone TEXT NOT NULL DEFAULT '',
          avatar_url TEXT NOT NULL DEFAULT '',
          agency TEXT NOT NULL DEFAULT '',
          licence_no TEXT NOT NULL DEFAULT '',
          home_json TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS homenet_conversations (
          id TEXT PRIMARY KEY,
          property_id TEXT NOT NULL,
          property_title TEXT NOT NULL,
          buyer_id TEXT NOT NULL,
          seller_id TEXT NOT NULL,
          buyer_read_at TEXT NOT NULL DEFAULT '',
          seller_read_at TEXT NOT NULL DEFAULT '',
          last_message_at TEXT NOT NULL,
          UNIQUE (property_id, buyer_id, seller_id)
        );
        CREATE TABLE IF NOT EXISTS homenet_messages (
          id TEXT PRIMARY KEY,
          conversation_id TEXT NOT NULL,
          sender_id TEXT NOT NULL,
          body TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_homenet_messages_conv ON homenet_messages (conversation_id, created_at);
        CREATE INDEX IF NOT EXISTS idx_homenet_messages_sender ON homenet_messages (sender_id, created_at);
        CREATE TABLE IF NOT EXISTS homenet_blocks (
          blocker_id TEXT NOT NULL,
          blocked_id TEXT NOT NULL,
          created_at TEXT NOT NULL,
          PRIMARY KEY (blocker_id, blocked_id)
        );
      `);

      // Examples are only for a new database: once removed in Admin they stay away.
      const started = (await db.execute("SELECT 1 FROM homenet_settings WHERE key = 'started'")).rows.length > 0;

      const agentCountRes = await db.execute('SELECT COUNT(*) AS n FROM homenet_agents');
      const agentCount = Number((agentCountRes.rows[0] as unknown as Record<string, unknown>)?.n ?? 0);
      const now = new Date().toISOString();

      if (!started && agentCount === 0) {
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
      if (!started && propCount === 0) {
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
      await addColumn(db, 'homenet_saved_searches', 'min_price', 'REAL NOT NULL DEFAULT 0');
      await addColumn(db, 'homenet_saved_searches', 'max_price', 'REAL NOT NULL DEFAULT 0');

      await db.execute(`
        CREATE TABLE IF NOT EXISTS homenet_news (
          id TEXT PRIMARY KEY,
          slug TEXT UNIQUE NOT NULL,
          title TEXT NOT NULL,
          category TEXT NOT NULL DEFAULT 'Market Insights',
          summary TEXT NOT NULL DEFAULT '',
          body TEXT NOT NULL DEFAULT '',
          image_url TEXT NOT NULL DEFAULT '/homenet/art/tower-downtown.svg',
          author TEXT NOT NULL DEFAULT 'HomeNet Research Desk',
          published_at TEXT NOT NULL
        )
      `);

      await addColumn(db, 'homenet_news', 'ar_json', "TEXT NOT NULL DEFAULT '{}'");

      const newsCountRes = await db.execute('SELECT COUNT(*) AS n FROM homenet_news');
      const newsCount = Number((newsCountRes.rows[0] as unknown as Record<string, unknown>)?.n ?? 0);
      if (!started && newsCount === 0) {
        const seedNews = [
          {
            id: 'hnn_dubai_prime',
            slug: 'dubai-waterfront-residences-outlook-2026',
            title: 'Palm Jumeirah & Jumeirah Bay Villas Lead Dubai Demand in 2026',
            category: 'Dubai Market',
            summary: 'Waterfront villas in Dubai continue to attract long-term residents and family offices with AED 15M+ budgets.',
            body: 'Prime waterfront inventory across Dubai remains tightly supplied as international relocations and infrastructure expansion lift residential demand.\n\nHomeNet Dubai advisors report sustained interest in turnkey 4- to 6-bedroom villas with private beach access, smart energy controls, and direct marina moorings.',
            imageUrl: '/homenet/images/house1.jpg',
            author: 'Layla Al-Mansoor'
          },
          {
            id: 'hnn_difc_grade_a',
            slug: 'difc-grade-a-commercial-leasing-surge',
            title: 'DIFC & Business Bay Grade-A Offices Hit Record Occupancy',
            category: 'Commercial Dubai',
            summary: 'Financial institutions and regional headquarters drive strong leasing demand for fitted floors in DIFC.',
            body: 'Firms establishing regional hubs in Dubai have compressed Grade-A office vacancy across DIFC and Downtown Dubai to multi-year lows.\n\nHomeNet Commercial tracks verified fitted floors with immediate handover across DIFC, Business Bay, and Dubai Media City.',
            imageUrl: '/homenet/images/office1.jpg',
            author: 'Tariq Al-Harbi'
          },
          {
            id: 'hnn_dubai_hills_guide',
            slug: 'dubai-hills-estate-family-villas-guide',
            title: 'Buyer Guide: Dubai Hills Estate & Arabian Ranches Communities',
            category: 'Buyer Guide',
            summary: 'Comparing golf-course villas, international school proximity, and AED 2M+ UAE Golden Visa eligibility in Dubai.',
            body: 'Master-planned Dubai villa communities combine greenery, golf courses, and direct highway links to Downtown Dubai and DXB airport.\n\nHomeNet compiles verified DLD service-charge schedules, floor plans, and rental yield benchmarks for every active Dubai listing.',
            imageUrl: '/homenet/images/house4.jpg',
            author: 'Nadia Haddad'
          },
          {
            id: 'hnn_downtown_marina',
            slug: 'downtown-dubai-vs-dubai-marina-rental-yields',
            title: 'Downtown Dubai vs. Dubai Marina: 2026 AED Rental Yields',
            category: 'Investor Desk',
            summary: 'Annual AED rental benchmarks, Ejari trends, and net yields for luxury apartments in Dubai’s top districts.',
            body: 'Both Downtown Dubai and Dubai Marina maintain strong annual occupancy backed by year-round tourism and corporate relocations.\n\nHomeNet advisors provide district-by-district AED yield comparisons and DLD transfer estimates for every apartment.',
            imageUrl: '/homenet/images/la_height.jpg',
            author: 'Omar Farooq'
          }
        ];
        for (let i = 0; i < seedNews.length; i++) {
          const n = seedNews[i];
          const ts = new Date(Date.now() - i * 86_400_000).toISOString();
          await db.execute({
            sql: `INSERT OR IGNORE INTO homenet_news
                  (id, slug, title, category, summary, body, image_url, author, published_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            args: [n.id, n.slug, n.title, n.category, n.summary, n.body, n.imageUrl, n.author, ts]
          });
        }
      }
      await replaceTemplatePhotos(db);
      await db.execute({
        sql: "INSERT OR IGNORE INTO homenet_settings (key, value, updated_at) VALUES ('started', 'true', ?)",
        args: [new Date().toISOString()]
      });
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

/** The homes, advisors and articles a new database starts with. They are made up, and the site says so. */
export const isExample = (id: string) => EXAMPLE_IDS.has(id);

/** Arabic texts of a listing, advisor or article, by field name. */
export type ArabicTexts = Record<string, string | string[]>;

function parseArabic(raw: unknown): ArabicTexts {
  try {
    const parsed = JSON.parse(String(raw || '{}'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/** New Arabic when it is given; otherwise the old one, without the fields whose own text has changed. */
function nextArabic<T extends { ar: ArabicTexts }>(cur: T, patch: Partial<T>): string {
  if (patch.ar) return JSON.stringify(patch.ar);
  return JSON.stringify(
    Object.fromEntries(
      Object.entries(cur.ar).filter(([field]) => {
        const next = patch[field as keyof T];
        return next === undefined || JSON.stringify(next) === JSON.stringify(cur[field as keyof T]);
      })
    )
  );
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
    avatarUrl: String(row.avatar_url || ART.person),
    rating: Number(row.rating ?? 4.8),
    verified: Boolean(row.verified),
    profileId: row.profile_id ? String(row.profile_id) : null,
    licenceNo: String(row.licence_no || ''),
    listingsCount: row.listings_count != null ? Number(row.listings_count) : undefined,
    ar: parseArabic(row.ar_json),
    example: isExample(String(row.id)),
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
    images: images.length ? images : [ART.villa],
    agentId,
    agent: agentId && agentMap ? agentMap.get(agentId) ?? null : null,
    ownerId: row.owner_id ? String(row.owner_id) : null,
    lat: row.lat != null ? Number(row.lat) : null,
    lng: row.lng != null ? Number(row.lng) : null,
    ar: parseArabic(row.ar_json),
    example: isExample(String(row.id)),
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

/** Verified advisors; members waiting for approval only with `includeUnverified`. */
export async function listAgents(options: { includeUnverified?: boolean } = {}): Promise<HomeNetAgent[]> {
  await ensureHomeNetSchema();
  const db = dbClient();
  const res = await db.execute(`
    SELECT a.*, (SELECT COUNT(*) FROM homenet_properties p WHERE p.agent_id = a.id AND p.status = 'active') AS listings_count
    FROM homenet_agents a
    ${options.includeUnverified ? '' : 'WHERE a.verified = 1'}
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
  licenceNo?: string;
  ar?: ArabicTexts;
}): Promise<HomeNetAgent> {
  await ensureHomeNetSchema();
  const db = dbClient();
  const id = makeId('agt');
  const now = new Date().toISOString();
  await db.execute({
    sql: `INSERT INTO homenet_agents
          (id, name, agency, role, phone, email, city, bio, avatar_url, rating, verified, licence_no, ar_json, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      id,
      input.name.trim(),
      input.agency.trim(),
      (input.role || 'Property Advisor').trim(),
      (input.phone || '').trim(),
      (input.email || '').trim(),
      (input.city || '').trim(),
      (input.bio || '').trim(),
      (input.avatarUrl || ART.person).trim(),
      Number.isFinite(input.rating) ? Number(input.rating) : 4.8,
      input.verified === false ? 0 : 1,
      (input.licenceNo || '').trim(),
      JSON.stringify(input.ar ?? {}),
      now
    ]
  });
  const res = await db.execute({ sql: 'SELECT * FROM homenet_agents WHERE id = ?', args: [id] });
  return rowToAgent(res.rows[0] as unknown as Record<string, unknown>);
}

export async function updateAgent(
  id: string,
  patch: Partial<{ name: string; agency: string; role: string; phone: string; email: string; city: string; bio: string; avatarUrl: string; rating: number; licenceNo: string; verified: boolean; ar: ArabicTexts }>
): Promise<HomeNetAgent | null> {
  await ensureHomeNetSchema();
  const db = dbClient();
  const existing = await db.execute({ sql: 'SELECT * FROM homenet_agents WHERE id = ?', args: [id] });
  if (!existing.rows[0]) return null;
  const cur = rowToAgent(existing.rows[0] as unknown as Record<string, unknown>);
  await db.execute({
    sql: `UPDATE homenet_agents
          SET name = ?, agency = ?, role = ?, phone = ?, email = ?, city = ?, bio = ?, avatar_url = ?, verified = ?,
              rating = ?, licence_no = ?, ar_json = ?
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
      patch.rating ?? cur.rating,
      patch.licenceNo?.trim() ?? cur.licenceNo ?? '',
      nextArabic(cur, patch),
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
  ownerId?: string;
}

export async function listProperties(filter: PropertyFilter = {}): Promise<HomeNetProperty[]> {
  await ensureHomeNetSchema();
  const db = dbClient();
  const [propRes, agents] = await Promise.all([
    db.execute('SELECT * FROM homenet_properties ORDER BY featured DESC, created_at DESC'),
    listAgents({ includeUnverified: true })
  ]);
  const agentMap = new Map(agents.map((a) => [a.id, a]));
  let list = propRes.rows.map((r) => rowToProperty(r as unknown as Record<string, unknown>, agentMap));

  if (!filter.includeAllStatuses) {
    const targetStatus = filter.status || 'active';
    if (targetStatus !== 'all') list = list.filter((p) => p.status === targetStatus);
  } else if (filter.status && filter.status !== 'all') {
    list = list.filter((p) => p.status === filter.status);
  }
  if (filter.ownerId) list = list.filter((p) => p.ownerId === filter.ownerId);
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
  const agents = await listAgents({ includeUnverified: true });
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
  ownerId?: string | null;
  ar?: ArabicTexts;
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
  const defaultImg = ART[input.category] ?? ART.villa;

  await db.execute({
    sql: `INSERT INTO homenet_properties
          (id, slug, title, purpose, category, price, currency, price_period, city, neighborhood, address,
           bedrooms, bathrooms, kitchens, area_sqft, year_built, featured, status, description,
           amenities_json, images_json, agent_id, owner_id, ar_json, lat, lng, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)`,
    args: [
      id,
      slug,
      input.title.trim(),
      purpose,
      input.category,
      Math.max(0, Number(input.price) || 0),
      (input.currency || 'AED').toUpperCase(),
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
      input.ownerId || null,
      JSON.stringify(input.ar ?? {}),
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
              amenities_json = ?, images_json = ?, agent_id = ?, ar_json = ?, updated_at = ?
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
      nextArabic(cur, patch as Partial<HomeNetProperty>),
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

// ---------- Saved Searches ----------

export interface HomeNetSavedSearch {
  id: string;
  userId: string;
  label: string;
  purpose: string;
  category: string;
  city: string;
  query: string;
  minBeds: number;
  minPrice: number;
  maxPrice: number;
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
      minPrice: Number(row.min_price ?? 0),
      maxPrice: Number(row.max_price ?? 0),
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
  minPrice?: number;
  maxPrice?: number;
}): Promise<HomeNetSavedSearch> {
  await ensureHomeNetSchema();
  const db = dbClient();
  const id = makeId('srch');
  const now = new Date().toISOString();
  await db.execute({
    sql: `INSERT INTO homenet_saved_searches (id, user_id, label, purpose, category, city, query, min_beds, min_price, max_price, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      id,
      input.userId,
      input.label.trim(),
      input.purpose || 'all',
      input.category || 'all',
      input.city || '',
      input.query || '',
      Math.max(0, Math.round(Number(input.minBeds ?? 0))),
      Math.max(0, Number(input.minPrice) || 0),
      Math.max(0, Number(input.maxPrice) || 0),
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
    minPrice: Math.max(0, Number(input.minPrice) || 0),
    maxPrice: Math.max(0, Number(input.maxPrice) || 0),
    createdAt: now
  };
}

export async function deleteSavedSearch(id: string, userId: string): Promise<void> {
  await ensureHomeNetSchema();
  const db = dbClient();
  await db.execute({ sql: 'DELETE FROM homenet_saved_searches WHERE id = ? AND user_id = ?', args: [id, userId] });
}

// ---------- Real Estate News & Blog ----------

export interface HomeNetNewsItem {
  id: string;
  slug: string;
  title: string;
  category: string;
  summary: string;
  body: string;
  imageUrl: string;
  author: string;
  publishedAt: string;
  ar: ArabicTexts;
  example: boolean;
}

function rowToNews(row: Record<string, unknown>): HomeNetNewsItem {
  return {
    id: String(row.id),
    slug: String(row.slug),
    title: String(row.title),
    category: String(row.category || 'Market Insights'),
    summary: String(row.summary || ''),
    body: String(row.body || ''),
    imageUrl: String(row.image_url || ART.news),
    author: String(row.author || 'HomeNet Research Desk'),
    publishedAt: String(row.published_at || ''),
    ar: parseArabic(row.ar_json),
    example: isExample(String(row.id))
  };
}

export async function listNews(): Promise<HomeNetNewsItem[]> {
  await ensureHomeNetSchema();
  const db = dbClient();
  const res = await db.execute('SELECT * FROM homenet_news ORDER BY published_at DESC');
  return res.rows.map((r) => rowToNews(r as unknown as Record<string, unknown>));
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
  ar?: ArabicTexts;
}): Promise<HomeNetNewsItem> {
  await ensureHomeNetSchema();
  const db = dbClient();
  const id = makeId('hnn');
  const slug = `${slugify(input.title)}-${randomBytes(2).toString('hex')}`;
  const now = new Date().toISOString();
  await db.execute({
    sql: `INSERT INTO homenet_news (id, slug, title, category, summary, body, image_url, author, ar_json, published_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      id,
      slug,
      input.title.trim(),
      (input.category || 'Market Insights').trim(),
      (input.summary || '').trim(),
      (input.body || '').trim(),
      (input.imageUrl || ART.news).trim(),
      (input.author || 'HomeNet Research Desk').trim(),
      JSON.stringify(input.ar ?? {}),
      now
    ]
  });
  return (await getNewsByIdOrSlug(id))!;
}

export async function updateNews(
  id: string,
  patch: Partial<Pick<HomeNetNewsItem, 'title' | 'category' | 'summary' | 'body' | 'imageUrl' | 'author' | 'publishedAt' | 'ar'>>
): Promise<HomeNetNewsItem | null> {
  const cur = await getNewsByIdOrSlug(id);
  if (!cur) return null;
  await dbClient().execute({
    sql: `UPDATE homenet_news
          SET title = ?, category = ?, summary = ?, body = ?, image_url = ?, author = ?, published_at = ?, ar_json = ?
          WHERE id = ?`,
    args: [
      patch.title ?? cur.title,
      patch.category ?? cur.category,
      patch.summary ?? cur.summary,
      patch.body ?? cur.body,
      patch.imageUrl ?? cur.imageUrl,
      patch.author ?? cur.author,
      patch.publishedAt ?? cur.publishedAt,
      nextArabic(cur, patch),
      cur.id
    ]
  });
  return getNewsByIdOrSlug(cur.id);
}

export async function deleteNews(id: string): Promise<void> {
  await ensureHomeNetSchema();
  const db = dbClient();
  await db.execute({ sql: 'DELETE FROM homenet_news WHERE id = ?', args: [id] });
}
