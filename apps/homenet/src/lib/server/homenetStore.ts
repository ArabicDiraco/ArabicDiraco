import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { createClient, type Client } from '@libsql/client';
import { ART, replaceTemplatePhotos } from './artwork';
import { GUIDES } from './guides';

/**
 * Standalone HomeNet Real Estate backend store (SQLite locally at `apps/homenet/.data/homenet.db`, or Turso in production).
 * Shared by the HomeNet website (`apps/homenet`), the Admin CMS (`apps/admin`), and the phone app (`apps/homenet/mobile`).
 */

export type PropertyPurpose = 'buy' | 'rent';
export type PropertyCategory = 'house' | 'apartment' | 'villa' | 'office' | 'plot';
/** What the owner wants: `active` is online, `pending` is paused. HomeNet has to approve it too, see `PropertyReview`. */
export type PropertyStatus = 'active' | 'pending' | 'sold' | 'rented';
export type PropertyReview = 'waiting' | 'approved' | 'refused';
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
  /** Number of the advertising permit from the Dubai Land Department (Trakheesi). */
  permitNo: string;
  /** Address in the QR code of that permit, where anyone can check it. */
  permitUrl: string;
  review: PropertyReview;
  /** Why HomeNet did not approve the home; for its owner. */
  reviewNote: string;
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
  /** Member this is a report about. */
  reportedId: string | null;
  reportedClosed: boolean;
  status: LeadStatus;
  createdAt: string;
}

export interface HomeNetStats {
  totalProperties: number;
  activeProperties: number;
  /** Placed by members and not checked yet. */
  waitingProperties: number;
  forSale: number;
  forRent: number;
  featuredProperties: number;
  totalAgents: number;
  waitingAgents: number;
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

/** Made-up advisors. They have no phone number or email address: those could belong to a real person. */
const SEED_AGENTS: Omit<HomeNetAgent, 'createdAt' | 'listingsCount' | 'ar' | 'example' | 'phone' | 'email'>[] = [
  {
    id: 'agt_layla',
    name: 'Layla Al-Mansoor',
    agency: 'HomeNet Prime Dubai',
    role: 'Senior Luxury Advisor · Palm Jumeirah',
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
    city: 'Dubai',
    bio: 'Burj Khalifa view penthouses, Emirates Hills estates, and turnkey executive rentals across Dubai.',
    avatarUrl: '/homenet/art/advisor-omar.svg',
    rating: 4.8,
    verified: true
  }
];

const SEED_PROPERTIES: Omit<
  HomeNetProperty,
  'createdAt' | 'updatedAt' | 'agent' | 'ar' | 'example' | 'permitNo' | 'permitUrl' | 'review' | 'reviewNote'
>[] = [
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
    images: ['/homenet/images/house4.jpg', '/homenet/images/room1.jpg', '/homenet/images/decor.jpg'],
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
    images: ['/homenet/images/house6.jpg', '/homenet/images/apartement.jpg', '/homenet/images/carousal3.jpg'],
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
    images: ['/homenet/images/house8.jpg', '/homenet/images/decor.jpg', '/homenet/images/house3.jpg'],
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

const EXAMPLE_IDS = new Set([
  ...SEED_AGENTS.map((a) => a.id),
  ...SEED_PROPERTIES.map((p) => p.id),
  // Articles of an earlier version.
  'hnn_dubai_prime',
  'hnn_difc_grade_a',
  'hnn_dubai_hills_guide',
  'hnn_downtown_marina'
]);

/** Homes that visitors find in the lists. The same rule as `isOnline`, for a query on `homenet_properties p`. */
const ONLINE_SQL = `p.status = 'active' AND p.review = 'approved'
  AND (p.permit_no <> '' OR p.id IN (${SEED_PROPERTIES.map((p) => `'${p.id}'`).join(', ')}))`;

type Shown = Pick<HomeNetProperty, 'status' | 'review' | 'permitNo' | 'example'>;

/** Approved by HomeNet, and with the permit number that Dubai asks for on every advert. */
const isCleared = (p: Shown) => p.review === 'approved' && (p.permitNo !== '' || p.example);

export const isOnline = (p: Shown) => p.status === 'active' && isCleared(p);

/** Everyone with the address can open it. A home that was sold or rented stays readable, but is no longer in the lists. */
export const isPublic = (p: Shown) => p.status !== 'pending' && isCleared(p);

/** Adds a column to a table made by an earlier version. */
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
      // The advertising permit, and HomeNet's own check before a home is shown.
      await addColumn(db, 'homenet_properties', 'permit_no', "TEXT NOT NULL DEFAULT ''");
      await addColumn(db, 'homenet_properties', 'permit_url', "TEXT NOT NULL DEFAULT ''");
      await addColumn(db, 'homenet_properties', 'review', "TEXT NOT NULL DEFAULT ''");
      await addColumn(db, 'homenet_properties', 'review_note', "TEXT NOT NULL DEFAULT ''");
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
                  (id, name, agency, role, city, bio, avatar_url, rating, verified, created_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            args: [a.id, a.name, a.agency, a.role, a.city, a.bio, a.avatarUrl, a.rating, a.verified ? 1 : 0, now]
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
      // A closed account cannot sign in, and its homes are hidden. A report names the member it is about.
      await addColumn(db, 'homenet_profiles', 'banned', 'INTEGER NOT NULL DEFAULT 0');
      await addColumn(db, 'homenet_leads', 'reported_id', 'TEXT');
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

      // The guides come once, also into a database of an earlier version. After that Admin decides.
      if ((await db.execute("SELECT 1 FROM homenet_settings WHERE key = 'guides'")).rows.length === 0) {
        for (const [i, g] of GUIDES.entries()) {
          await db.execute({
            sql: `INSERT OR IGNORE INTO homenet_news
                  (id, slug, title, category, summary, body, image_url, author, ar_json, published_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?, 'HomeNet', ?, ?)`,
            args: [
              g.id,
              g.slug,
              g.title,
              g.category,
              g.summary,
              g.body,
              g.imageUrl,
              JSON.stringify({ ...g.ar, author: 'هوم نت' }),
              `2026-12-24T00:0${9 - i}:00.000Z`
            ]
          });
        }
        await db.execute({
          sql: "INSERT OR IGNORE INTO homenet_settings (key, value, updated_at) VALUES ('guides', 'true', ?)",
          args: [new Date().toISOString()]
        });
      }
      await replaceTemplatePhotos(db);
      // The example advisors of an earlier version had made-up phone numbers and addresses.
      await db.execute(
        "UPDATE homenet_agents SET phone = '', email = '' WHERE id || ':' || email IN ('agt_layla:layla@homenet.ae', 'agt_tariq:tariq@homenet.ae', 'agt_nadia:nadia@homenet.ae', 'agt_omar:omar@homenet.ae')"
      );
      // Homes from before that check: the ones members placed still have to be looked at.
      await db.execute(
        "UPDATE homenet_properties SET review = CASE WHEN owner_id IS NULL THEN 'approved' ELSE 'waiting' END WHERE review = ''"
      );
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

/** The homes and advisors a new database starts with. They are made up, and the site says so. */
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
    rating: Number(row.rating ?? 0),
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
    currency: String(row.currency || 'AED'),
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
    permitNo: String(row.permit_no || ''),
    permitUrl: String(row.permit_url || ''),
    review: (['approved', 'refused'].includes(String(row.review)) ? String(row.review) : 'waiting') as PropertyReview,
    reviewNote: String(row.review_note || ''),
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
    reportedId: row.reported_id ? String(row.reported_id) : null,
    reportedClosed: Boolean(row.reported_closed),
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
    SELECT a.*, (SELECT COUNT(*) FROM homenet_properties p WHERE p.agent_id = a.id AND ${ONLINE_SQL}) AS listings_count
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
      Number.isFinite(input.rating) ? Number(input.rating) : 0,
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
  /** Without it only homes that are online. */
  status?: string;
  includeAllStatuses?: boolean;
  ownerId?: string;
}

export async function listProperties(filter: PropertyFilter = {}): Promise<HomeNetProperty[]> {
  await ensureHomeNetSchema();
  const db = dbClient();
  const where: string[] = [];
  const args: string[] = [];
  if (!filter.includeAllStatuses && (filter.status || 'active') === 'active') where.push(ONLINE_SQL);
  else if (filter.status && filter.status !== 'all') {
    where.push('p.status = ?');
    args.push(filter.status);
  }
  if (filter.ownerId) {
    where.push('p.owner_id = ?');
    args.push(filter.ownerId);
  }
  const [propRes, agents] = await Promise.all([
    db.execute({
      sql: `SELECT p.* FROM homenet_properties p ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
            ORDER BY p.featured DESC, p.created_at DESC`,
      args
    }),
    listAgents({ includeUnverified: true })
  ]);
  const agentMap = new Map(agents.map((a) => [a.id, a]));
  let list = propRes.rows.map((r) => rowToProperty(r as unknown as Record<string, unknown>, agentMap));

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

const isAdvisorOf = (p: HomeNetProperty, profileId: string) => !!p.agent?.verified && p.agent.profileId === profileId;

/** A home as someone may open it: one that is not public is only there for who placed it and for its advisor. */
export async function getPropertyFor(idOrSlug: string, profileId?: string | null): Promise<HomeNetProperty | null> {
  const property = await getPropertyByIdOrSlug(idOrSlug);
  if (!property || isPublic(property)) return property;
  return profileId && (property.ownerId === profileId || isAdvisorOf(property, profileId)) ? property : null;
}

/** Homes of other members who chose this member as their advisor. */
export async function listAdvisedFor(profileId: string): Promise<HomeNetProperty[]> {
  const homes = await listProperties({ includeAllStatuses: true });
  return homes.filter((p) => p.ownerId && p.ownerId !== profileId && isAdvisorOf(p, profileId));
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
  permitNo?: string;
  permitUrl?: string;
  /** Homes of members wait for HomeNet; homes made in Admin are approved. */
  review?: PropertyReview;
  reviewNote?: string;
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
           bedrooms, bathrooms, kitchens, area_sqft, year_built, featured, status, permit_no, permit_url, review, review_note,
           description, amenities_json, images_json, agent_id, owner_id, ar_json, lat, lng, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)`,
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
      input.permitNo || '',
      input.permitUrl || '',
      input.review ?? (input.ownerId ? 'waiting' : 'approved'),
      input.reviewNote || '',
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
              area_sqft = ?, year_built = ?, featured = ?, status = ?, permit_no = ?, permit_url = ?, review = ?,
              review_note = ?, description = ?, amenities_json = ?, images_json = ?, agent_id = ?, ar_json = ?, updated_at = ?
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
      patch.permitNo ?? cur.permitNo,
      patch.permitUrl ?? cur.permitUrl,
      patch.review ?? cur.review,
      patch.reviewNote ?? cur.reviewNote,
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

/** Everything visitors sent, newest first. */
export async function listLeads(): Promise<HomeNetLead[]> {
  await ensureHomeNetSchema();
  const res = await dbClient()
    .execute(`SELECT l.*, (SELECT banned FROM homenet_profiles p WHERE p.id = l.reported_id) AS reported_closed
     FROM homenet_leads l ORDER BY l.created_at DESC LIMIT 1000`);
  return res.rows.map((r) => rowToLead(r as unknown as Record<string, unknown>));
}

/** Requests for the homes a member placed, and those for them as an advisor. */
export async function listLeadsFor(profileId: string): Promise<HomeNetLead[]> {
  await ensureHomeNetSchema();
  const res = await dbClient().execute({
    sql: `SELECT l.* FROM homenet_leads l
          WHERE l.reported_id IS NULL
            AND (l.property_id IN (SELECT id FROM homenet_properties WHERE owner_id = ?1)
              OR l.agent_id IN (SELECT id FROM homenet_agents WHERE profile_id = ?1 AND verified = 1))
          ORDER BY l.created_at DESC LIMIT 500`,
    args: [profileId]
  });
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
  /** Member a report is about. */
  reportedId?: string | null;
}): Promise<HomeNetLead> {
  await ensureHomeNetSchema();
  const db = dbClient();
  const id = makeId('lead');
  const now = new Date().toISOString();
  await db.execute({
    sql: `INSERT INTO homenet_leads
          (id, property_id, property_title, agent_id, name, email, phone, message, preferred_date, reported_id, status, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?)`,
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
      input.reportedId || null,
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

/** True when the home is saved now, false when it no longer is, null when there is no such home. */
export async function toggleFavorite(userId: string, propertyId: string): Promise<boolean | null> {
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
  if (!(await getPropertyFor(propertyId))) return null;
  await db.execute({
    sql: 'INSERT INTO homenet_favorites (user_id, property_id, created_at) VALUES (?, ?, ?)',
    args: [userId, propertyId, new Date().toISOString()]
  });
  return true;
}

// ---------- Stats ----------

export async function getHomeNetStats(): Promise<HomeNetStats> {
  await ensureHomeNetSchema();
  const res = await dbClient().execute(`
    SELECT
      (SELECT COUNT(*) FROM homenet_properties) AS total,
      (SELECT COUNT(*) FROM homenet_properties p WHERE ${ONLINE_SQL}) AS online,
      (SELECT COUNT(*) FROM homenet_properties WHERE status = 'active' AND review = 'waiting') AS waiting,
      (SELECT COUNT(*) FROM homenet_properties p WHERE ${ONLINE_SQL} AND p.purpose = 'buy') AS for_sale,
      (SELECT COALESCE(SUM(p.price), 0) FROM homenet_properties p WHERE ${ONLINE_SQL} AND p.purpose = 'buy') AS value,
      (SELECT COUNT(*) FROM homenet_properties WHERE featured = 1) AS featured,
      (SELECT COUNT(*) FROM homenet_agents WHERE verified = 1) AS agents,
      (SELECT COUNT(*) FROM homenet_agents a JOIN homenet_profiles m ON m.id = a.profile_id
        WHERE a.verified = 0 AND m.kind = 'agent' AND m.banned = 0) AS waiting_agents,
      (SELECT COUNT(*) FROM homenet_leads) AS leads,
      (SELECT COUNT(*) FROM homenet_leads WHERE status = 'new') AS new_leads
  `);
  const row = res.rows[0] as unknown as Record<string, unknown>;
  const n = (name: string) => Number(row[name] ?? 0);
  return {
    totalProperties: n('total'),
    activeProperties: n('online'),
    waitingProperties: n('waiting'),
    forSale: n('for_sale'),
    forRent: n('online') - n('for_sale'),
    featuredProperties: n('featured'),
    totalAgents: n('agents'),
    waitingAgents: n('waiting_agents'),
    totalLeads: n('leads'),
    newLeads: n('new_leads'),
    portfolioValue: n('value')
  };
}

export type WaitingKind = 'request' | 'report' | 'home' | 'advisor';

/** Everything that waits for an answer or approval in Admin; the same rules as the numbers above. */
export async function listWaiting(): Promise<{ kind: WaitingKind; id: string }[]> {
  await ensureHomeNetSchema();
  const res = await dbClient().execute(`
    SELECT CASE WHEN property_id IS NULL AND property_title LIKE 'Report: %' THEN 'report' ELSE 'request' END AS kind, id
      FROM homenet_leads WHERE status = 'new'
    UNION ALL
    SELECT 'home', id FROM homenet_properties WHERE status = 'active' AND review = 'waiting'
    UNION ALL
    SELECT 'advisor', a.id FROM homenet_agents a JOIN homenet_profiles m ON m.id = a.profile_id
      WHERE a.verified = 0 AND m.kind = 'agent' AND m.banned = 0
  `);
  return res.rows.map((row) => ({ kind: String(row.kind) as WaitingKind, id: String(row.id) }));
}

/** What is real on the site, and how many made-up homes, advisors and articles it still has. */
export async function countRealAndExamples(): Promise<{ homes: number; advisors: number; examples: number }> {
  await ensureHomeNetSchema();
  const ids = async (sql: string) => (await dbClient().execute(sql)).rows.map((row) => String(row.id));
  const [homes, advisors, all] = await Promise.all([
    ids(`SELECT p.id FROM homenet_properties p WHERE ${ONLINE_SQL}`),
    ids('SELECT id FROM homenet_agents WHERE verified = 1'),
    ids('SELECT id FROM homenet_properties UNION ALL SELECT id FROM homenet_agents UNION ALL SELECT id FROM homenet_news')
  ]);
  const real = (list: string[]) => list.filter((id) => !isExample(id)).length;
  return { homes: real(homes), advisors: real(advisors), examples: all.length - real(all) };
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
