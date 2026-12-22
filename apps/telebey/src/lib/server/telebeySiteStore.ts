import { createClient, type Client, type Row } from '@libsql/client';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { MARQUEE_ROW_1, MARQUEE_ROW_2, MARQUEE_ROW_3, SHOP_PRODUCTS, STORES } from '$lib/data/telebey';
import { logAudit } from './telebeyStore';

export interface SupportedCountry {
  id: string;
  name: string;
  flag: string;
  rowGroup: number; // 1, 2, or 3
  isActive: boolean;
  createdAt: string;
}

export interface CommunityReply {
  id: string;
  postId: string;
  userId: string;
  authorName: string;
  authorUsername: string;
  content: string;
  createdAt: string;
}

export interface CommunityPost {
  id: string;
  userId: string;
  authorName: string;
  authorUsername: string;
  role: string;
  content: string;
  topic: string;
  likes: number;
  likedByMe: boolean;
  replies: CommunityReply[];
  createdAt: string;
}

export interface StoreProduct {
  id: string;
  handle: string;
  name: string;
  description: string;
  priceCents: number;
  category: string;
  stock: number;
  image: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RetailStore {
  id: string;
  name: string;
  address: string;
  phone: string;
  hours: string;
  city: string;
  pinX: string;
  pinY: string;
  isActive: boolean;
  createdAt: string;
}

export interface SavedWishlistItem {
  productId: string;
  productName: string;
  variantName: string;
  unitPrice: number;
  image: string;
  createdAt: string;
}

export interface SupportMessage {
  id: string;
  kind: 'support' | 'homenet';
  userId: string | null;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved';
  createdAt: string;
}

export interface UserTelebeyProfile {
  userId: string;
  displayName: string;
  email: string;
  phone: string;
  preferredApn: string;
  billingAlerts: boolean;
  language: string;
  updatedAt: string;
}

let client: Client | null = null;
let ready: Promise<void> | null = null;

function getDbUrl(): string {
  const envUrl = process.env.TELEBEY_DATABASE_URL?.trim();
  if (envUrl) return envUrl;
  const dbPath = resolve(process.cwd(), '.data', 'telebey.db');
  mkdirSync(dirname(dbPath), { recursive: true });
  return `file:${dbPath}`;
}

function getClient(): Client {
  if (!client) {
    client = createClient({
      url: getDbUrl(),
      authToken: process.env.TELEBEY_DATABASE_AUTH_TOKEN?.trim() || undefined
    });
  }
  return client;
}

async function ensureReady(): Promise<Client> {
  const db = getClient();
  if (!ready) {
    ready = initSiteSchema(db).catch((err) => {
      ready = null;
      throw err;
    });
  }
  await ready;
  return db;
}

async function initSiteSchema(db: Client): Promise<void> {
  await db.batch(
    [
      `CREATE TABLE IF NOT EXISTS telebey_community_posts (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        author_name TEXT NOT NULL,
        author_username TEXT NOT NULL DEFAULT '',
        role TEXT NOT NULL DEFAULT 'Member',
        content TEXT NOT NULL,
        topic TEXT NOT NULL DEFAULT 'General',
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_community_replies (
        id TEXT PRIMARY KEY,
        post_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        author_name TEXT NOT NULL,
        author_username TEXT NOT NULL DEFAULT '',
        content TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_community_likes (
        post_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (post_id, user_id)
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_products (
        id TEXT PRIMARY KEY,
        handle TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        price_cents INTEGER NOT NULL DEFAULT 0,
        category TEXT NOT NULL DEFAULT 'Smartphones',
        stock INTEGER NOT NULL DEFAULT 25,
        image TEXT NOT NULL DEFAULT '/assets/hero-phone.png',
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_stores (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        address TEXT NOT NULL,
        phone TEXT NOT NULL DEFAULT '',
        hours TEXT NOT NULL DEFAULT '',
        city TEXT NOT NULL DEFAULT '',
        pin_x TEXT NOT NULL DEFAULT '50%',
        pin_y TEXT NOT NULL DEFAULT '50%',
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_wishlists (
        user_id TEXT NOT NULL,
        product_id TEXT NOT NULL,
        product_name TEXT NOT NULL,
        variant_name TEXT NOT NULL DEFAULT '',
        unit_price INTEGER NOT NULL DEFAULT 0,
        image TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        PRIMARY KEY (user_id, product_id)
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_messages (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL DEFAULT 'support',
        user_id TEXT,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        subject TEXT NOT NULL,
        message TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'open',
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_user_profiles (
        user_id TEXT PRIMARY KEY,
        display_name TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL DEFAULT '',
        phone TEXT NOT NULL DEFAULT '',
        preferred_apn TEXT NOT NULL DEFAULT 'internet',
        billing_alerts INTEGER NOT NULL DEFAULT 1,
        language TEXT NOT NULL DEFAULT 'en',
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_countries (
        id TEXT PRIMARY KEY,
        name TEXT UNIQUE NOT NULL,
        flag TEXT NOT NULL DEFAULT '🌍',
        row_group INTEGER NOT NULL DEFAULT 1,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      )`
    ],
    'write'
  );

  await seedCatalogAndStores(db);
}

async function seedCatalogAndStores(db: Client): Promise<void> {
  const now = new Date().toISOString();

  // NOTE: Community posts are intentionally NEVER seeded with fake posts.
  // Only real user-submitted discussions appear in /community.

  const prodCount = Number((await db.execute('SELECT COUNT(*) AS c FROM telebey_products')).rows[0]?.c ?? 0);
  if (prodCount === 0) {
    for (const p of SHOP_PRODUCTS) {
      await db.execute({
        sql: `INSERT OR IGNORE INTO telebey_products
          (id, handle, name, description, price_cents, category, stock, image, is_active, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, 25, ?, 1, ?, ?)`,
        args: [p.id, p.handle, p.name, p.description, p.price, p.category, p.image, now, now]
      });
    }
  }

  const storeCount = Number((await db.execute('SELECT COUNT(*) AS c FROM telebey_stores')).rows[0]?.c ?? 0);
  if (storeCount === 0) {
    for (const s of STORES) {
      await db.execute({
        sql: `INSERT OR IGNORE INTO telebey_stores
          (id, name, address, phone, hours, city, pin_x, pin_y, is_active, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        args: [`store-${s.id}`, s.name, s.address, s.phone, s.hours, s.city, s.pinX, s.pinY, now]
      });
    }
  }

  const countryCount = Number((await db.execute('SELECT COUNT(*) AS c FROM telebey_countries')).rows[0]?.c ?? 0);
  if (countryCount === 0) {
    const groups = [
      { row: 1, items: MARQUEE_ROW_1 },
      { row: 2, items: MARQUEE_ROW_2 },
      { row: 3, items: MARQUEE_ROW_3 }
    ];
    for (const g of groups) {
      for (const c of g.items) {
        const slug = c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        await db.execute({
          sql: 'INSERT OR IGNORE INTO telebey_countries (id, name, flag, row_group, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)',
          args: [`country-${slug}`, c.name, c.flag, g.row, now]
        });
      }
    }
  }
}

// ─── Community (100% Real User Data) ────────────────────────────────────────

export async function listCommunityPosts(currentUserId?: string | null): Promise<{
  posts: CommunityPost[];
  topics: Array<{ name: string; count: number }>;
}> {
  const db = await ensureReady();
  const [postRes, replyRes, likeRes] = await Promise.all([
    db.execute('SELECT * FROM telebey_community_posts ORDER BY created_at DESC LIMIT 100'),
    db.execute('SELECT * FROM telebey_community_replies ORDER BY created_at ASC'),
    db.execute('SELECT post_id, user_id FROM telebey_community_likes')
  ]);

  const repliesByPost = new Map<string, CommunityReply[]>();
  for (const r of replyRes.rows) {
    const postId = String(r.post_id);
    const list = repliesByPost.get(postId) ?? [];
    list.push({
      id: String(r.id),
      postId,
      userId: String(r.user_id),
      authorName: String(r.author_name),
      authorUsername: String(r.author_username ?? ''),
      content: String(r.content),
      createdAt: String(r.created_at)
    });
    repliesByPost.set(postId, list);
  }

  const likesByPost = new Map<string, Set<string>>();
  for (const l of likeRes.rows) {
    const postId = String(l.post_id);
    const set = likesByPost.get(postId) ?? new Set<string>();
    set.add(String(l.user_id));
    likesByPost.set(postId, set);
  }

  const topicCounts = new Map<string, number>();
  const posts: CommunityPost[] = postRes.rows.map((r) => {
    const id = String(r.id);
    const topic = String(r.topic || 'General');
    topicCounts.set(topic, (topicCounts.get(topic) ?? 0) + 1);
    const likeSet = likesByPost.get(id);
    return {
      id,
      userId: String(r.user_id),
      authorName: String(r.author_name),
      authorUsername: String(r.author_username ?? ''),
      role: String(r.role ?? 'Member'),
      content: String(r.content),
      topic,
      likes: likeSet?.size ?? 0,
      likedByMe: !!(currentUserId && likeSet?.has(currentUserId)),
      replies: repliesByPost.get(id) ?? [],
      createdAt: String(r.created_at)
    };
  });

  const topics = Array.from(topicCounts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  return { posts, topics };
}

export async function createCommunityPost(input: {
  userId: string;
  authorName: string;
  authorUsername: string;
  role?: string;
  content: string;
  topic?: string;
}): Promise<CommunityPost> {
  const db = await ensureReady();
  const content = String(input.content ?? '').trim();
  if (content.length < 2) throw new Error('Write a message before publishing.');
  if (content.length > 2000) throw new Error('Post must be 2000 characters or fewer.');

  const topic = String(input.topic ?? 'General').trim().slice(0, 40) || 'General';
  const id = `post-${randomBytes(5).toString('hex')}`;
  const now = new Date().toISOString();

  await db.execute({
    sql: `INSERT INTO telebey_community_posts (id, user_id, author_name, author_username, role, content, topic, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [id, input.userId, input.authorName, input.authorUsername, input.role || 'Member', content, topic, now]
  });

  await logAudit(input.authorUsername || input.userId, 'COMMUNITY_POST', id, `Published discussion in ${topic}`);

  return {
    id,
    userId: input.userId,
    authorName: input.authorName,
    authorUsername: input.authorUsername,
    role: input.role || 'Member',
    content,
    topic,
    likes: 0,
    likedByMe: false,
    replies: [],
    createdAt: now
  };
}

export async function createCommunityReply(input: {
  postId: string;
  userId: string;
  authorName: string;
  authorUsername: string;
  content: string;
}): Promise<CommunityReply> {
  const db = await ensureReady();
  const content = String(input.content ?? '').trim();
  if (!content) throw new Error('Reply cannot be empty.');
  if (content.length > 1000) throw new Error('Reply must be 1000 characters or fewer.');

  const exists = await db.execute({ sql: 'SELECT id FROM telebey_community_posts WHERE id = ?', args: [input.postId] });
  if (exists.rows.length === 0) throw new Error('Post not found.');

  const id = `rep-${randomBytes(5).toString('hex')}`;
  const now = new Date().toISOString();
  await db.execute({
    sql: `INSERT INTO telebey_community_replies (id, post_id, user_id, author_name, author_username, content, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`,
    args: [id, input.postId, input.userId, input.authorName, input.authorUsername, content, now]
  });

  return {
    id,
    postId: input.postId,
    userId: input.userId,
    authorName: input.authorName,
    authorUsername: input.authorUsername,
    content,
    createdAt: now
  };
}

export async function toggleCommunityLike(postId: string, userId: string): Promise<{ likes: number; likedByMe: boolean }> {
  const db = await ensureReady();
  const exists = await db.execute({ sql: 'SELECT id FROM telebey_community_posts WHERE id = ?', args: [postId] });
  if (exists.rows.length === 0) throw new Error('Post not found.');

  const already = await db.execute({
    sql: 'SELECT 1 FROM telebey_community_likes WHERE post_id = ? AND user_id = ?',
    args: [postId, userId]
  });

  let likedByMe: boolean;
  if (already.rows.length > 0) {
    await db.execute({
      sql: 'DELETE FROM telebey_community_likes WHERE post_id = ? AND user_id = ?',
      args: [postId, userId]
    });
    likedByMe = false;
  } else {
    await db.execute({
      sql: 'INSERT INTO telebey_community_likes (post_id, user_id, created_at) VALUES (?, ?, ?)',
      args: [postId, userId, new Date().toISOString()]
    });
    likedByMe = true;
  }

  const cnt = Number((await db.execute({ sql: 'SELECT COUNT(*) AS c FROM telebey_community_likes WHERE post_id = ?', args: [postId] })).rows[0]?.c ?? 0);
  return { likes: cnt, likedByMe };
}

export async function deleteCommunityPost(postId: string, actor: { userId?: string | null; isAdmin: boolean }): Promise<boolean> {
  const db = await ensureReady();
  const row = await db.execute({ sql: 'SELECT user_id FROM telebey_community_posts WHERE id = ?', args: [postId] });
  if (row.rows.length === 0) return false;
  const ownerId = String(row.rows[0].user_id);
  if (!actor.isAdmin && actor.userId !== ownerId) {
    throw new Error('You can only delete your own posts.');
  }
  await db.batch(
    [
      { sql: 'DELETE FROM telebey_community_likes WHERE post_id = ?', args: [postId] },
      { sql: 'DELETE FROM telebey_community_replies WHERE post_id = ?', args: [postId] },
      { sql: 'DELETE FROM telebey_community_posts WHERE id = ?', args: [postId] }
    ],
    'write'
  );
  await logAudit(actor.isAdmin ? 'admin' : actor.userId || 'member', 'DELETE_COMMUNITY_POST', postId, 'Deleted community post');
  return true;
}

// ─── Products (Real DB Store Catalog) ───────────────────────────────────────

function rowToProduct(r: Row): StoreProduct {
  return {
    id: String(r.id),
    handle: String(r.handle),
    name: String(r.name),
    description: String(r.description ?? ''),
    priceCents: Number(r.price_cents ?? 0),
    category: String(r.category ?? 'Smartphones'),
    stock: Number(r.stock ?? 0),
    image: String(r.image ?? '/assets/hero-phone.png'),
    isActive: Number(r.is_active ?? 1) === 1,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at)
  };
}

export async function listProducts(includeInactive = false): Promise<StoreProduct[]> {
  const db = await ensureReady();
  const sql = includeInactive
    ? 'SELECT * FROM telebey_products ORDER BY created_at ASC'
    : 'SELECT * FROM telebey_products WHERE is_active = 1 ORDER BY created_at ASC';
  const res = await db.execute(sql);
  return res.rows.map(rowToProduct);
}

export async function createProduct(input: Partial<StoreProduct>, actor = 'admin'): Promise<StoreProduct> {
  const db = await ensureReady();
  const name = String(input.name ?? '').trim();
  if (!name) throw new Error('Product name is required.');
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `item-${Date.now()}`;
  const id = `prod-${randomBytes(4).toString('hex')}`;
  const handle = String(input.handle ?? '').trim() || `${slug}-${randomBytes(2).toString('hex')}`;
  const now = new Date().toISOString();

  await db.execute({
    sql: `INSERT INTO telebey_products
      (id, handle, name, description, price_cents, category, stock, image, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      id,
      handle,
      name,
      String(input.description ?? '').trim(),
      Math.max(0, Math.round(Number(input.priceCents ?? 0))),
      String(input.category || 'Smartphones').trim(),
      Math.max(0, Math.round(Number(input.stock ?? 20))),
      String(input.image || '/assets/hero-phone.png').trim(),
      input.isActive === false ? 0 : 1,
      now,
      now
    ]
  });

  await logAudit(actor, 'CREATE_PRODUCT', id, `Created store product ${name}`);
  const row = await db.execute({ sql: 'SELECT * FROM telebey_products WHERE id = ?', args: [id] });
  return rowToProduct(row.rows[0]);
}

export async function updateProduct(id: string, input: Partial<StoreProduct>, actor = 'admin'): Promise<StoreProduct | null> {
  const db = await ensureReady();
  const cur = await db.execute({ sql: 'SELECT * FROM telebey_products WHERE id = ?', args: [id] });
  if (!cur.rows[0]) return null;
  const ex = rowToProduct(cur.rows[0]);
  const now = new Date().toISOString();

  await db.execute({
    sql: `UPDATE telebey_products SET
      name = ?, description = ?, price_cents = ?, category = ?, stock = ?, image = ?, is_active = ?, updated_at = ?
      WHERE id = ?`,
    args: [
      input.name !== undefined ? String(input.name).trim() || ex.name : ex.name,
      input.description !== undefined ? String(input.description).trim() : ex.description,
      input.priceCents !== undefined ? Math.max(0, Math.round(Number(input.priceCents))) : ex.priceCents,
      input.category !== undefined ? String(input.category).trim() || ex.category : ex.category,
      input.stock !== undefined ? Math.max(0, Math.round(Number(input.stock))) : ex.stock,
      input.image !== undefined ? String(input.image).trim() || ex.image : ex.image,
      input.isActive !== undefined ? (input.isActive ? 1 : 0) : ex.isActive ? 1 : 0,
      now,
      id
    ]
  });

  await logAudit(actor, 'UPDATE_PRODUCT', id, `Updated product ${input.name ?? ex.name}`);
  const next = await db.execute({ sql: 'SELECT * FROM telebey_products WHERE id = ?', args: [id] });
  return rowToProduct(next.rows[0]);
}

export async function deleteProduct(id: string, actor = 'admin'): Promise<boolean> {
  const db = await ensureReady();
  const res = await db.execute({ sql: 'DELETE FROM telebey_products WHERE id = ?', args: [id] });
  if (res.rowsAffected > 0) {
    await logAudit(actor, 'DELETE_PRODUCT', id, `Deleted product ${id}`);
    return true;
  }
  return false;
}

// ─── Retail Stores (Real DB Store Locator) ──────────────────────────────────

function rowToStore(r: Row): RetailStore {
  return {
    id: String(r.id),
    name: String(r.name),
    address: String(r.address),
    phone: String(r.phone ?? ''),
    hours: String(r.hours ?? ''),
    city: String(r.city ?? ''),
    pinX: String(r.pin_x ?? '50%'),
    pinY: String(r.pin_y ?? '50%'),
    isActive: Number(r.is_active ?? 1) === 1,
    createdAt: String(r.created_at)
  };
}

export async function listStores(includeInactive = false): Promise<RetailStore[]> {
  const db = await ensureReady();
  const sql = includeInactive
    ? 'SELECT * FROM telebey_stores ORDER BY created_at ASC'
    : 'SELECT * FROM telebey_stores WHERE is_active = 1 ORDER BY created_at ASC';
  const res = await db.execute(sql);
  return res.rows.map(rowToStore);
}

export async function createStore(input: Partial<RetailStore>, actor = 'admin'): Promise<RetailStore> {
  const db = await ensureReady();
  const name = String(input.name ?? '').trim();
  const address = String(input.address ?? '').trim();
  if (!name || !address) throw new Error('Store name and address are required.');
  const id = `store-${randomBytes(4).toString('hex')}`;
  const now = new Date().toISOString();

  await db.execute({
    sql: `INSERT INTO telebey_stores (id, name, address, phone, hours, city, pin_x, pin_y, is_active, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      id,
      name,
      address,
      String(input.phone ?? '').trim(),
      String(input.hours ?? '9:00 AM - 8:00 PM').trim(),
      String(input.city ?? '').trim(),
      String(input.pinX || '50%').trim(),
      String(input.pinY || '50%').trim(),
      input.isActive === false ? 0 : 1,
      now
    ]
  });

  await logAudit(actor, 'CREATE_STORE', id, `Added store ${name} (${input.city ?? ''})`);
  const row = await db.execute({ sql: 'SELECT * FROM telebey_stores WHERE id = ?', args: [id] });
  return rowToStore(row.rows[0]);
}

export async function deleteStore(id: string, actor = 'admin'): Promise<boolean> {
  const db = await ensureReady();
  const res = await db.execute({ sql: 'DELETE FROM telebey_stores WHERE id = ?', args: [id] });
  if (res.rowsAffected > 0) {
    await logAudit(actor, 'DELETE_STORE', id, `Deleted store ${id}`);
    return true;
  }
  return false;
}

// ─── Member Wishlists (DB-persisted) ────────────────────────────────────────

export async function listUserWishlist(userId: string): Promise<SavedWishlistItem[]> {
  const db = await ensureReady();
  const res = await db.execute({
    sql: 'SELECT * FROM telebey_wishlists WHERE user_id = ? ORDER BY created_at DESC',
    args: [userId]
  });
  return res.rows.map((r) => ({
    productId: String(r.product_id),
    productName: String(r.product_name),
    variantName: String(r.variant_name ?? ''),
    unitPrice: Number(r.unit_price ?? 0),
    image: String(r.image ?? ''),
    createdAt: String(r.created_at)
  }));
}

export async function toggleUserWishlist(
  userId: string,
  item: { productId: string; productName: string; variantName?: string; unitPrice: number; image?: string }
): Promise<{ saved: boolean; items: SavedWishlistItem[] }> {
  const db = await ensureReady();
  const cur = await db.execute({
    sql: 'SELECT 1 FROM telebey_wishlists WHERE user_id = ? AND product_id = ?',
    args: [userId, item.productId]
  });
  let saved: boolean;
  if (cur.rows.length > 0) {
    await db.execute({
      sql: 'DELETE FROM telebey_wishlists WHERE user_id = ? AND product_id = ?',
      args: [userId, item.productId]
    });
    saved = false;
  } else {
    await db.execute({
      sql: `INSERT INTO telebey_wishlists (user_id, product_id, product_name, variant_name, unit_price, image, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: [userId, item.productId, item.productName, item.variantName ?? '', Math.round(item.unitPrice), item.image ?? '', new Date().toISOString()]
    });
    saved = true;
  }
  return { saved, items: await listUserWishlist(userId) };
}

export async function removeUserWishlist(userId: string, productId: string): Promise<SavedWishlistItem[]> {
  const db = await ensureReady();
  await db.execute({
    sql: 'DELETE FROM telebey_wishlists WHERE user_id = ? AND product_id = ?',
    args: [userId, productId]
  });
  return listUserWishlist(userId);
}

// ─── Support & HomeNet Requests (/mail & /homenet) ──────────────────────────

function rowToMessage(r: Row): SupportMessage {
  return {
    id: String(r.id),
    kind: (String(r.kind) as SupportMessage['kind']) || 'support',
    userId: r.user_id ? String(r.user_id) : null,
    name: String(r.name),
    email: String(r.email),
    subject: String(r.subject),
    message: String(r.message),
    status: (String(r.status) as SupportMessage['status']) || 'open',
    createdAt: String(r.created_at)
  };
}

export async function listMessages(filter?: { userId?: string | null; email?: string | null }): Promise<SupportMessage[]> {
  const db = await ensureReady();
  let sql = 'SELECT * FROM telebey_messages';
  const args: string[] = [];
  if (filter?.userId || filter?.email) {
    sql += ' WHERE user_id = ? OR lower(email) = lower(?)';
    args.push(filter.userId ?? '__none__', filter.email ?? '__none__');
  }
  sql += ' ORDER BY created_at DESC LIMIT 100';
  const res = await db.execute({ sql, args });
  return res.rows.map(rowToMessage);
}

export async function createMessage(input: {
  kind?: 'support' | 'homenet';
  userId?: string | null;
  name: string;
  email: string;
  subject: string;
  message: string;
}): Promise<SupportMessage> {
  const db = await ensureReady();
  const name = String(input.name ?? '').trim();
  const email = String(input.email ?? '').trim();
  const subject = String(input.subject ?? '').trim();
  const message = String(input.message ?? '').trim();
  if (!name || !email || !subject || !message) {
    throw new Error('Name, email, subject, and message are required.');
  }
  const id = `msg-${randomUUID().slice(0, 8)}`;
  const kind = input.kind === 'homenet' ? 'homenet' : 'support';
  const now = new Date().toISOString();

  await db.execute({
    sql: `INSERT INTO telebey_messages (id, kind, user_id, name, email, subject, message, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?)`,
    args: [id, kind, input.userId ?? null, name, email, subject, message, now]
  });

  await logAudit(email, kind === 'homenet' ? 'HOMENET_REQUEST' : 'SUPPORT_MESSAGE', id, subject);
  const row = await db.execute({ sql: 'SELECT * FROM telebey_messages WHERE id = ?', args: [id] });
  return rowToMessage(row.rows[0]);
}

export async function updateMessageStatus(id: string, status: SupportMessage['status'], actor = 'admin'): Promise<SupportMessage | null> {
  const db = await ensureReady();
  const res = await db.execute({ sql: 'UPDATE telebey_messages SET status = ? WHERE id = ?', args: [status, id] });
  if (res.rowsAffected === 0) return null;
  await logAudit(actor, 'UPDATE_MESSAGE', id, `Marked message ${status}`);
  const row = await db.execute({ sql: 'SELECT * FROM telebey_messages WHERE id = ?', args: [id] });
  return row.rows[0] ? rowToMessage(row.rows[0]) : null;
}

// ─── Member Profile Preferences ─────────────────────────────────────────────

export async function getUserProfile(user: { id: string; displayName: string; email: string }): Promise<UserTelebeyProfile> {
  const db = await ensureReady();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_user_profiles WHERE user_id = ?', args: [user.id] });
  if (res.rows[0]) {
    const r = res.rows[0];
    return {
      userId: String(r.user_id),
      displayName: String(r.display_name || user.displayName),
      email: String(r.email || user.email),
      phone: String(r.phone ?? ''),
      preferredApn: String(r.preferred_apn || 'internet'),
      billingAlerts: Number(r.billing_alerts ?? 1) === 1,
      language: String(r.language || 'en'),
      updatedAt: String(r.updated_at)
    };
  }
  return {
    userId: user.id,
    displayName: user.displayName,
    email: user.email,
    phone: '',
    preferredApn: 'internet',
    billingAlerts: true,
    language: 'en',
    updatedAt: new Date().toISOString()
  };
}

export async function saveUserProfile(
  user: { id: string; displayName: string; email: string },
  input: { phone?: string; preferredApn?: string; billingAlerts?: boolean; language?: string }
): Promise<UserTelebeyProfile> {
  const db = await ensureReady();
  const cur = await getUserProfile(user);
  const now = new Date().toISOString();
  const next: UserTelebeyProfile = {
    userId: user.id,
    displayName: user.displayName,
    email: user.email,
    phone: input.phone !== undefined ? String(input.phone).trim().slice(0, 40) : cur.phone,
    preferredApn: input.preferredApn !== undefined ? String(input.preferredApn).trim().slice(0, 64) || 'internet' : cur.preferredApn,
    billingAlerts: input.billingAlerts !== undefined ? Boolean(input.billingAlerts) : cur.billingAlerts,
    language: input.language !== undefined ? String(input.language).trim().slice(0, 8) || 'en' : cur.language,
    updatedAt: now
  };

  await db.execute({
    sql: `INSERT INTO telebey_user_profiles (user_id, display_name, email, phone, preferred_apn, billing_alerts, language, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        display_name = excluded.display_name,
        email = excluded.email,
        phone = excluded.phone,
        preferred_apn = excluded.preferred_apn,
        billing_alerts = excluded.billing_alerts,
        language = excluded.language,
        updated_at = excluded.updated_at`,
    args: [next.userId, next.displayName, next.email, next.phone, next.preferredApn, next.billingAlerts ? 1 : 0, next.language, now]
  });

  await logAudit(user.email, 'UPDATE_PROFILE', user.id, `Updated preferences (APN=${next.preferredApn})`);
  return next;
}

// ─── Supported Roaming Countries (Real DB) ──────────────────────────────────

export async function listCountries(includeInactive = false): Promise<SupportedCountry[]> {
  const db = await ensureReady();
  const sql = includeInactive
    ? 'SELECT * FROM telebey_countries ORDER BY row_group ASC, name ASC'
    : 'SELECT * FROM telebey_countries WHERE is_active = 1 ORDER BY row_group ASC, name ASC';
  const res = await db.execute(sql);
  return res.rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    flag: String(r.flag ?? '🌍'),
    rowGroup: Number(r.row_group ?? 1),
    isActive: Number(r.is_active ?? 1) === 1,
    createdAt: String(r.created_at)
  }));
}

export async function createCountry(input: { name: string; flag?: string; rowGroup?: number }, actor = 'admin'): Promise<SupportedCountry> {
  const db = await ensureReady();
  const name = String(input.name ?? '').trim();
  if (!name) throw new Error('Country name is required.');
  const flag = String(input.flag || '🌍').trim();
  const rowGroup = Math.min(3, Math.max(1, Number(input.rowGroup ?? 1)));
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const id = `country-${slug}-${randomBytes(2).toString('hex')}`;
  const now = new Date().toISOString();

  await db.execute({
    sql: 'INSERT INTO telebey_countries (id, name, flag, row_group, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)',
    args: [id, name, flag, rowGroup, now]
  });

  await logAudit(actor, 'CREATE_COUNTRY', id, `Added supported country ${name}`);
  return { id, name, flag, rowGroup, isActive: true, createdAt: now };
}

export async function deleteCountry(id: string, actor = 'admin'): Promise<boolean> {
  const db = await ensureReady();
  const res = await db.execute({ sql: 'DELETE FROM telebey_countries WHERE id = ?', args: [id] });
  if (res.rowsAffected > 0) {
    await logAudit(actor, 'DELETE_COUNTRY', id, `Removed supported country ${id}`);
    return true;
  }
  return false;
}
