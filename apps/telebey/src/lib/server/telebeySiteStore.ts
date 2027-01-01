import type { Client, Row } from '@libsql/client';
import { randomBytes, randomUUID } from 'node:crypto';
import { MARQUEE_ROW_1, MARQUEE_ROW_2, MARQUEE_ROW_3, SHOP_PRODUCTS } from '$lib/data/telebey';
import { addColumns, openDb } from './db';
import { cached, invalidateCache } from './fastCache';
import type { Member } from './ownEmail';
import { logAudit } from './telebeyStore';

export interface SupportedCountry {
  id: string;
  name: string;
  flag: string;
  rowGroup: number; // 1, 2, or 3
  isActive: boolean;
  createdAt: string;
}

/** Everybody can read the community, so it says nothing about who somebody is but a first name. */
export interface CommunityReply {
  id: string;
  postId: string;
  /** Written by whoever is asking. */
  mine: boolean;
  authorName: string;
  /** Only for Admin. */
  authorUsername?: string;
  content: string;
  createdAt: string;
}

export interface CommunityPollOption {
  index: number;
  label: string;
  votes: number;
}

export interface CommunityPoll {
  question: string;
  options: CommunityPollOption[];
  totalVotes: number;
  myVote: number | null;
}

export interface CommunityRoom {
  slug: string;
  name: string;
  shortName: string;
  description: string;
  topic: string;
  color: string;
  accent: string;
  sticker: string;
  threadCount: number;
  memberCount: number;
  joined: boolean;
  latestActivityAt: string | null;
  latestPreview: string;
}

export interface CommunityMemberSummary {
  id: string;
  name: string;
  role: string;
  postsCount: number;
  repliesCount: number;
  solvedCount: number;
  joinedRooms: string[];
  following: boolean;
  isMe: boolean;
  lastActiveAt: string;
}

export interface CommunityPost {
  id: string;
  mine: boolean;
  authorId: string;
  authorName: string;
  authorUsername?: string;
  role: string;
  title: string;
  content: string;
  topic: string;
  roomSlug: string;
  kind: 'discussion' | 'question' | 'poll';
  solvedReplyId: string;
  pinned: boolean;
  locked: boolean;
  poll: CommunityPoll | null;
  likes: number;
  likedByMe: boolean;
  replies: CommunityReply[];
  createdAt: string;
}

export const COMMUNITY_ROOMS: ReadonlyArray<{
  slug: string;
  name: string;
  shortName: string;
  description: string;
  topic: string;
  color: string;
  accent: string;
  sticker: string;
}> = [
  {
    slug: 'sim-setup',
    name: 'eSIM & SIM Setup',
    shortName: 'eSIM',
    description: 'QR installs, APN settings, dual-SIM and iPhone or Android setup.',
    topic: 'SIM Setup',
    color: '#d9edfe',
    accent: '#0b62c4',
    sticker: '/stickers/full-bars.svg'
  },
  {
    slug: 'uae-saudi',
    name: 'UAE & Saudi Network',
    shortName: 'UAE & KSA',
    description: 'Dubai, Abu Dhabi, Riyadh and GCC coverage, speeds and tips.',
    topic: '5G Plans',
    color: '#fff1c4',
    accent: '#8a5a00',
    sticker: '/stickers/habibi.svg'
  },
  {
    slug: 'homenet',
    name: 'HomeNet 5G',
    shortName: 'HomeNet',
    description: '5G router placement, apartment signal checks and home Wi-Fi.',
    topic: 'HomeNet',
    color: '#d2f4ea',
    accent: '#0c6b50',
    sticker: '/stickers/hello.svg'
  },
  {
    slug: 'travel',
    name: 'Travel & Roaming',
    shortName: 'Travel',
    description: 'Landing connected in Europe, GCC and international destinations.',
    topic: 'Travel',
    color: '#ffe0d8',
    accent: '#b42318',
    sticker: '/stickers/landed.svg'
  },
  {
    slug: 'plans',
    name: 'Plans & Billing',
    shortName: 'Plans',
    description: 'Picking data allowances, top-ups, renewals and team accounts.',
    topic: 'General',
    color: '#e8e4ff',
    accent: '#4338ca',
    sticker: '/stickers/paid.svg'
  },
  {
    slug: 'help',
    name: 'Ask for Help',
    shortName: 'Help',
    description: 'Get answers from other members and mark the reply that fixed it.',
    topic: 'Support',
    color: '#eaf4fe',
    accent: '#10203a',
    sticker: '/stickers/typing.svg'
  }
];

function topicToRoomSlug(topic: string, explicitSlug?: string): string {
  const clean = String(explicitSlug ?? '').trim().toLowerCase();
  if (COMMUNITY_ROOMS.some((r) => r.slug === clean)) return clean;
  const lower = String(topic ?? '').trim().toLowerCase();
  if (lower.includes('sim')) return 'sim-setup';
  if (lower.includes('5g') || lower.includes('uae') || lower.includes('saudi')) return 'uae-saudi';
  if (lower.includes('home')) return 'homenet';
  if (lower.includes('travel') || lower.includes('roam')) return 'travel';
  if (lower.includes('support') || lower.includes('help')) return 'help';
  return 'plans';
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
  kind: 'support' | 'homenet' | 'delete'; // delete: a signed-in member asked to delete their account
  userId: string | null;
  /** Whose account it was sent from, and whether that address is theirs for sure. Null: not signed in, so the address below is only what somebody typed. */
  account: { email: string; sure: boolean } | null;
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

let ready: Promise<void> | null = null;

async function ensureReady(): Promise<Client> {
  const db = await openDb();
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
      `CREATE TABLE IF NOT EXISTS telebey_community_group_members (
        room_slug TEXT NOT NULL,
        user_id TEXT NOT NULL,
        member_name TEXT NOT NULL DEFAULT '',
        joined_at TEXT NOT NULL,
        PRIMARY KEY (room_slug, user_id)
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_community_poll_votes (
        post_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        option_index INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (post_id, user_id)
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_community_reports (
        id TEXT PRIMARY KEY,
        post_id TEXT NOT NULL,
        reply_id TEXT NOT NULL DEFAULT '',
        user_id TEXT NOT NULL,
        reason TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'open',
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_community_follows (
        follower_id TEXT NOT NULL,
        target_user_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (follower_id, target_user_id)
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_products (
        id TEXT PRIMARY KEY,
        handle TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        price_cents INTEGER NOT NULL DEFAULT 0,
        category TEXT NOT NULL DEFAULT 'Smartphones',
        stock INTEGER NOT NULL DEFAULT 25,
        image TEXT NOT NULL DEFAULT '/products/phone-z1.svg',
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
        account_email TEXT NOT NULL DEFAULT '',
        account_sure INTEGER NOT NULL DEFAULT 0,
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
  await addColumns(db, 'telebey_messages', { account_email: "TEXT NOT NULL DEFAULT ''", account_sure: 'INTEGER NOT NULL DEFAULT 0' });
  await addColumns(db, 'telebey_community_posts', {
    title: "TEXT NOT NULL DEFAULT ''",
    room_slug: "TEXT NOT NULL DEFAULT 'plans'",
    kind: "TEXT NOT NULL DEFAULT 'discussion'",
    solved_reply_id: "TEXT NOT NULL DEFAULT ''",
    pinned: 'INTEGER NOT NULL DEFAULT 0',
    locked: 'INTEGER NOT NULL DEFAULT 0',
    poll_question: "TEXT NOT NULL DEFAULT ''",
    poll_options_json: "TEXT NOT NULL DEFAULT '[]'"
  });
  await db.batch(
    [
      'CREATE INDEX IF NOT EXISTS idx_telebey_messages_user_created ON telebey_messages (user_id, created_at DESC)',
      'CREATE INDEX IF NOT EXISTS idx_telebey_community_posts_created ON telebey_community_posts (created_at DESC)',
      'CREATE INDEX IF NOT EXISTS idx_telebey_community_replies_post ON telebey_community_replies (post_id, created_at ASC)',
      'CREATE INDEX IF NOT EXISTS idx_telebey_community_members_room ON telebey_community_group_members (room_slug, joined_at DESC)',
      'CREATE INDEX IF NOT EXISTS idx_telebey_community_votes_post ON telebey_community_poll_votes (post_id)',
      'CREATE INDEX IF NOT EXISTS idx_telebey_products_active ON telebey_products (is_active, created_at ASC)',
      'CREATE INDEX IF NOT EXISTS idx_telebey_stores_active ON telebey_stores (is_active, created_at ASC)',
      'CREATE INDEX IF NOT EXISTS idx_telebey_countries_active ON telebey_countries (is_active, row_group, name)'
    ],
    'write'
  );

  await seedCatalogAndStores(db);
}

const OLD_SEED_IMAGES: Record<string, string> = {
  prod_1: '/assets/iphone15.png',
  prod_2: '/assets/hero-phone.png',
  prod_3: '/assets/s24ultra.png',
  prod_4: '/assets/hero-phone.png',
  prod_5: '/assets/iphone15.png',
  prod_6: '/assets/s24ultra.png'
};

async function seedCatalogAndStores(db: Client): Promise<void> {
  const now = new Date().toISOString();

  // Starter content goes in once. After that, whatever is deleted in Admin stays deleted.
  await db.execute('CREATE TABLE IF NOT EXISTS telebey_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
  const seeded = (await db.execute("SELECT 1 FROM telebey_meta WHERE key = 'catalog_seeded'")).rows.length > 0;

  // NOTE: Community posts are intentionally NEVER seeded with fake posts.
  // Only real user-submitted discussions appear in /community.

  const prodCount = Number((await db.execute('SELECT COUNT(*) AS c FROM telebey_products')).rows[0]?.c ?? 0);
  if (!seeded && prodCount === 0) {
    // Stock starts at zero, so nothing sells until Admin says it is on the shelf. SIMs have their own stock.
    for (const p of SHOP_PRODUCTS) {
      await db.execute({
        sql: `INSERT OR IGNORE INTO telebey_products
          (id, handle, name, description, price_cents, category, stock, image, is_active, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
        args: [p.id, p.handle, p.name, p.description, p.price, p.category, p.image, p.hidden ? 0 : 1, now, now]
      });
    }
  }

  // Databases seeded before the illustrations existed still point at the old stock photos.
  // Only untouched seed rows are updated; images chosen in Admin stay as they are.
  await db.batch(
    SHOP_PRODUCTS.map((p) => ({
      sql: 'UPDATE telebey_products SET image = ? WHERE id = ? AND image = ?',
      args: [p.image, p.id, OLD_SEED_IMAGES[p.id] ?? '']
    })),
    'write'
  );

  // Once: takes the SIMs off sale that started on sale before. One that somebody edited in Admin stays as it is.
  const first = await db.execute({ sql: "INSERT OR IGNORE INTO telebey_meta (key, value) VALUES ('products_2', ?)", args: [now] });
  if (first.rowsAffected > 0) {
    await db.batch(
      SHOP_PRODUCTS.filter((p) => p.hidden).map((p) => ({ sql: 'UPDATE telebey_products SET is_active = 0 WHERE id = ? AND updated_at = created_at', args: [p.id] })),
      'write'
    );
  }

  const countryCount = Number((await db.execute('SELECT COUNT(*) AS c FROM telebey_countries')).rows[0]?.c ?? 0);
  if (!seeded && countryCount === 0) {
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

  await db.execute("INSERT OR IGNORE INTO telebey_meta (key, value) VALUES ('catalog_seeded', '1')");
}

// ─── Community (100% Real User Data) ────────────────────────────────────────

/** Names come from the start of an email address. “jan.jansen84” would give half of that away, so everybody sees “Jan”. */
function publicName(name: string): string {
  const first = name.split(/[^\p{L}]+/u).find((part) => part.length > 1) ?? '';
  return first ? first[0].toUpperCase() + first.slice(1, 20) : 'Member';
}

export async function listCommunityPosts(currentUserId?: string | null, forAdmin = false): Promise<{
  posts: CommunityPost[];
  topics: Array<{ name: string; count: number }>;
  rooms: CommunityRoom[];
  members: CommunityMemberSummary[];
}> {
  const db = await ensureReady();
  const [postRes, replyRes, likeRes, groupRes, voteRes, followRes] = await Promise.all([
    db.execute('SELECT * FROM telebey_community_posts ORDER BY pinned DESC, created_at DESC LIMIT 150'),
    db.execute('SELECT * FROM telebey_community_replies ORDER BY created_at ASC'),
    db.execute('SELECT post_id, user_id FROM telebey_community_likes'),
    db.execute('SELECT room_slug, user_id, member_name, joined_at FROM telebey_community_group_members'),
    db.execute('SELECT post_id, user_id, option_index FROM telebey_community_poll_votes'),
    currentUserId
      ? db.execute({ sql: 'SELECT target_user_id FROM telebey_community_follows WHERE follower_id = ?', args: [currentUserId] })
      : Promise.resolve({ rows: [] as Row[] })
  ]);

  const author = (r: Row) =>
    forAdmin ? { authorName: String(r.author_name), authorUsername: String(r.author_username ?? '') } : { authorName: publicName(String(r.author_name)) };

  const repliesByPost = new Map<string, CommunityReply[]>();
  const replyAuthorById = new Map<string, string>();
  const memberStats = new Map<
    string,
    { name: string; role: string; postsCount: number; repliesCount: number; solvedCount: number; joinedRooms: Set<string>; lastActiveAt: string }
  >();
  const touchMember = (uid: string, rawName: string, role: string, ts: string) => {
    if (!uid) return;
    const prev = memberStats.get(uid);
    if (!prev) {
      memberStats.set(uid, {
        name: publicName(rawName),
        role: role || 'Member',
        postsCount: 0,
        repliesCount: 0,
        solvedCount: 0,
        joinedRooms: new Set<string>(),
        lastActiveAt: ts
      });
    } else {
      if (ts > prev.lastActiveAt) prev.lastActiveAt = ts;
      if (rawName && prev.name === 'Member') prev.name = publicName(rawName);
    }
  };

  for (const r of replyRes.rows) {
    const postId = String(r.post_id);
    const uid = String(r.user_id ?? '');
    const id = String(r.id);
    const ts = String(r.created_at);
    replyAuthorById.set(id, uid);
    touchMember(uid, String(r.author_name ?? ''), 'Member', ts);
    const m = memberStats.get(uid);
    if (m) m.repliesCount += 1;
    const list = repliesByPost.get(postId) ?? [];
    list.push({
      id,
      postId,
      mine: uid === currentUserId,
      ...author(r),
      content: String(r.content),
      createdAt: ts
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

  const votesByPost = new Map<string, Array<{ userId: string; optionIndex: number }>>();
  for (const v of voteRes.rows) {
    const postId = String(v.post_id);
    const list = votesByPost.get(postId) ?? [];
    list.push({ userId: String(v.user_id), optionIndex: Number(v.option_index ?? 0) });
    votesByPost.set(postId, list);
  }

  const membersByRoom = new Map<string, Set<string>>();
  for (const g of groupRes.rows) {
    const slug = String(g.room_slug);
    const uid = String(g.user_id);
    const ts = String(g.joined_at ?? '');
    const set = membersByRoom.get(slug) ?? new Set<string>();
    set.add(uid);
    membersByRoom.set(slug, set);
    touchMember(uid, String(g.member_name ?? ''), 'Member', ts);
    memberStats.get(uid)?.joinedRooms.add(slug);
  }

  const followingSet = new Set<string>(followRes.rows.map((r) => String(r.target_user_id)));

  const topicCounts = new Map<string, number>();
  const roomThreads = new Map<string, { count: number; latestAt: string | null; preview: string }>();

  const posts: CommunityPost[] = postRes.rows.map((r) => {
    const id = String(r.id);
    const uid = String(r.user_id ?? '');
    const topic = String(r.topic || 'General');
    const roomSlug = topicToRoomSlug(topic, String(r.room_slug ?? ''));
    const createdAt = String(r.created_at);
    const title = String(r.title ?? '');
    const content = String(r.content ?? '');
    const solvedReplyId = String(r.solved_reply_id ?? '');

    touchMember(uid, String(r.author_name ?? ''), String(r.role ?? 'Member'), createdAt);
    const authorStats = memberStats.get(uid);
    if (authorStats) authorStats.postsCount += 1;

    if (solvedReplyId) {
      const solverUid = replyAuthorById.get(solvedReplyId);
      if (solverUid) {
        const solver = memberStats.get(solverUid);
        if (solver) solver.solvedCount += 1;
      }
    }

    topicCounts.set(topic, (topicCounts.get(topic) ?? 0) + 1);
    const rt = roomThreads.get(roomSlug) ?? { count: 0, latestAt: null, preview: '' };
    rt.count += 1;
    if (!rt.latestAt || createdAt > rt.latestAt) {
      rt.latestAt = createdAt;
      rt.preview = (title || content).slice(0, 96);
    }
    roomThreads.set(roomSlug, rt);

    let poll: CommunityPoll | null = null;
    const pollQ = String(r.poll_question ?? '').trim();
    if (pollQ) {
      try {
        const rawOpts = JSON.parse(String(r.poll_options_json ?? '[]'));
        if (Array.isArray(rawOpts) && rawOpts.length >= 2) {
          const postVotes = votesByPost.get(id) ?? [];
          const counts = new Map<number, number>();
          let myVote: number | null = null;
          for (const pv of postVotes) {
            counts.set(pv.optionIndex, (counts.get(pv.optionIndex) ?? 0) + 1);
            if (currentUserId && pv.userId === currentUserId) myVote = pv.optionIndex;
          }
          poll = {
            question: pollQ,
            options: rawOpts.map((label: unknown, index: number) => ({
              index,
              label: String(label),
              votes: counts.get(index) ?? 0
            })),
            totalVotes: postVotes.length,
            myVote
          };
        }
      } catch {
        poll = null;
      }
    }

    const kindRaw = String(r.kind ?? 'discussion');
    const kind: 'discussion' | 'question' | 'poll' =
      poll ? 'poll' : kindRaw === 'question' ? 'question' : 'discussion';

    const likeSet = likesByPost.get(id);
    return {
      id,
      mine: uid === currentUserId,
      authorId: uid,
      ...author(r),
      role: String(r.role ?? 'Member'),
      title,
      content,
      topic,
      roomSlug,
      kind,
      solvedReplyId,
      pinned: Number(r.pinned ?? 0) === 1,
      locked: Number(r.locked ?? 0) === 1,
      poll,
      likes: likeSet?.size ?? 0,
      likedByMe: !!(currentUserId && likeSet?.has(currentUserId)),
      replies: repliesByPost.get(id) ?? [],
      createdAt
    };
  });

  const topics = Array.from(topicCounts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  const rooms: CommunityRoom[] = COMMUNITY_ROOMS.map((room) => {
    const rt = roomThreads.get(room.slug);
    const mset = membersByRoom.get(room.slug);
    return {
      ...room,
      threadCount: rt?.count ?? 0,
      memberCount: mset?.size ?? 0,
      joined: !!(currentUserId && mset?.has(currentUserId)),
      latestActivityAt: rt?.latestAt ?? null,
      latestPreview: rt?.preview ?? ''
    };
  });

  const members: CommunityMemberSummary[] = Array.from(memberStats.entries())
    .map(([id, m]) => ({
      id,
      name: m.name,
      role: m.role,
      postsCount: m.postsCount,
      repliesCount: m.repliesCount,
      solvedCount: m.solvedCount,
      joinedRooms: Array.from(m.joinedRooms),
      following: followingSet.has(id),
      isMe: id === currentUserId,
      lastActiveAt: m.lastActiveAt
    }))
    .sort((a, b) => b.solvedCount - a.solvedCount || b.postsCount + b.repliesCount - (a.postsCount + a.repliesCount) || b.lastActiveAt.localeCompare(a.lastActiveAt));

  return { posts, topics, rooms, members };
}

export async function createCommunityPost(input: {
  userId: string;
  authorName: string;
  authorUsername: string;
  role?: string;
  title?: string;
  content: string;
  topic?: string;
  roomSlug?: string;
  kind?: 'discussion' | 'question' | 'poll';
  pollQuestion?: string;
  pollOptions?: string[];
}): Promise<CommunityPost> {
  const db = await ensureReady();
  const title = String(input.title ?? '').trim().slice(0, 140);
  const content = String(input.content ?? '').trim();
  if (content.length < 2) throw new Error('Write a message before publishing.');
  if (content.length > 2000) throw new Error('Post must be 2000 characters or fewer.');

  const roomSlug = topicToRoomSlug(input.topic ?? 'General', input.roomSlug);
  const roomDef = COMMUNITY_ROOMS.find((r) => r.slug === roomSlug);
  const topic = String(input.topic ?? roomDef?.topic ?? 'General').trim().slice(0, 40) || 'General';

  const cleanOptions = (input.pollOptions ?? [])
    .map((o) => String(o ?? '').trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, 5);
  const pollQuestion = cleanOptions.length >= 2 ? String(input.pollQuestion || title || 'Quick poll').trim().slice(0, 160) : '';
  const kind: 'discussion' | 'question' | 'poll' =
    pollQuestion ? 'poll' : input.kind === 'question' || roomSlug === 'help' ? 'question' : 'discussion';

  const id = `post-${randomBytes(5).toString('hex')}`;
  const now = new Date().toISOString();

  await db.execute({
    sql: `INSERT INTO telebey_community_posts (id, user_id, author_name, author_username, role, title, content, topic, room_slug, kind, poll_question, poll_options_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      id,
      input.userId,
      input.authorName,
      input.authorUsername,
      input.role || 'Member',
      title,
      content,
      topic,
      roomSlug,
      kind,
      pollQuestion,
      JSON.stringify(pollQuestion ? cleanOptions : []),
      now
    ]
  });

  await logAudit(input.authorUsername || input.userId, 'COMMUNITY_POST', id, `Published ${kind} in ${roomSlug}`);

  return {
    id,
    mine: true,
    authorId: input.userId,
    authorName: publicName(input.authorName),
    role: input.role || 'Member',
    title,
    content,
    topic,
    roomSlug,
    kind,
    solvedReplyId: '',
    pinned: false,
    locked: false,
    poll: pollQuestion
      ? {
          question: pollQuestion,
          options: cleanOptions.map((label, index) => ({ index, label, votes: 0 })),
          totalVotes: 0,
          myVote: null
        }
      : null,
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

  const exists = await db.execute({ sql: 'SELECT id, locked FROM telebey_community_posts WHERE id = ?', args: [input.postId] });
  if (exists.rows.length === 0) throw new Error('Post not found.');
  if (Number(exists.rows[0].locked ?? 0) === 1) throw new Error('This discussion is locked.');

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
    mine: true,
    authorName: publicName(input.authorName),
    content,
    createdAt: now
  };
}

export async function toggleCommunityGroup(roomSlug: string, userId: string, memberName: string): Promise<{ joined: boolean; memberCount: number }> {
  const db = await ensureReady();
  const slug = roomSlug.trim().toLowerCase();
  if (!COMMUNITY_ROOMS.some((r) => r.slug === slug)) throw new Error('Group not found.');

  const already = await db.execute({
    sql: 'SELECT 1 FROM telebey_community_group_members WHERE room_slug = ? AND user_id = ?',
    args: [slug, userId]
  });

  let joined: boolean;
  if (already.rows.length > 0) {
    await db.execute({
      sql: 'DELETE FROM telebey_community_group_members WHERE room_slug = ? AND user_id = ?',
      args: [slug, userId]
    });
    joined = false;
  } else {
    await db.execute({
      sql: 'INSERT INTO telebey_community_group_members (room_slug, user_id, member_name, joined_at) VALUES (?, ?, ?, ?)',
      args: [slug, userId, memberName, new Date().toISOString()]
    });
    joined = true;
  }

  const cnt = Number((await db.execute({ sql: 'SELECT COUNT(*) AS c FROM telebey_community_group_members WHERE room_slug = ?', args: [slug] })).rows[0]?.c ?? 0);
  return { joined, memberCount: cnt };
}

export async function voteCommunityPoll(postId: string, userId: string, optionIndex: number): Promise<CommunityPoll> {
  const db = await ensureReady();
  const row = await db.execute({ sql: 'SELECT poll_question, poll_options_json FROM telebey_community_posts WHERE id = ?', args: [postId] });
  if (row.rows.length === 0) throw new Error('Post not found.');
  const question = String(row.rows[0].poll_question ?? '').trim();
  const rawOpts: unknown = JSON.parse(String(row.rows[0].poll_options_json ?? '[]'));
  if (!question || !Array.isArray(rawOpts) || optionIndex < 0 || optionIndex >= rawOpts.length) {
    throw new Error('Poll option not found.');
  }

  await db.execute({
    sql: `INSERT INTO telebey_community_poll_votes (post_id, user_id, option_index, created_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT (post_id, user_id) DO UPDATE SET option_index = excluded.option_index, created_at = excluded.created_at`,
    args: [postId, userId, optionIndex, new Date().toISOString()]
  });

  const voteRows = await db.execute({ sql: 'SELECT user_id, option_index FROM telebey_community_poll_votes WHERE post_id = ?', args: [postId] });
  const counts = new Map<number, number>();
  for (const v of voteRows.rows) {
    const idx = Number(v.option_index ?? 0);
    counts.set(idx, (counts.get(idx) ?? 0) + 1);
  }
  return {
    question,
    options: rawOpts.map((label, index) => ({ index, label: String(label), votes: counts.get(index) ?? 0 })),
    totalVotes: voteRows.rows.length,
    myVote: optionIndex
  };
}

export async function markCommunitySolved(
  postId: string,
  replyId: string,
  actor: { userId?: string | null; isAdmin: boolean }
): Promise<{ solvedReplyId: string }> {
  const db = await ensureReady();
  const row = await db.execute({ sql: 'SELECT user_id, solved_reply_id FROM telebey_community_posts WHERE id = ?', args: [postId] });
  if (row.rows.length === 0) throw new Error('Post not found.');
  const ownerId = String(row.rows[0].user_id);
  if (!actor.isAdmin && actor.userId !== ownerId) {
    throw new Error('Only the author can pick the best answer.');
  }
  const nextId = replyId && replyId !== String(row.rows[0].solved_reply_id ?? '') ? replyId : '';
  if (nextId) {
    const rep = await db.execute({ sql: 'SELECT 1 FROM telebey_community_replies WHERE id = ? AND post_id = ?', args: [nextId, postId] });
    if (rep.rows.length === 0) throw new Error('Reply not found.');
  }
  await db.execute({ sql: 'UPDATE telebey_community_posts SET solved_reply_id = ? WHERE id = ?', args: [nextId, postId] });
  return { solvedReplyId: nextId };
}

export async function reportCommunityItem(input: {
  postId: string;
  replyId?: string;
  userId: string;
  reason: string;
}): Promise<{ id: string }> {
  const db = await ensureReady();
  const reason = String(input.reason ?? '').trim().slice(0, 400);
  if (reason.length < 3) throw new Error('Tell us briefly why you are reporting this.');
  const exists = await db.execute({ sql: 'SELECT id FROM telebey_community_posts WHERE id = ?', args: [input.postId] });
  if (exists.rows.length === 0) throw new Error('Post not found.');
  const id = `rpt-${randomBytes(5).toString('hex')}`;
  await db.execute({
    sql: 'INSERT INTO telebey_community_reports (id, post_id, reply_id, user_id, reason, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    args: [id, input.postId, String(input.replyId ?? ''), input.userId, reason, 'open', new Date().toISOString()]
  });
  await logAudit(input.userId, 'COMMUNITY_REPORT', input.postId, reason);
  return { id };
}

export async function toggleCommunityFollow(followerId: string, targetUserId: string): Promise<{ following: boolean }> {
  const db = await ensureReady();
  const target = targetUserId.trim();
  if (!target || target === followerId) throw new Error('Cannot follow yourself.');
  const already = await db.execute({
    sql: 'SELECT 1 FROM telebey_community_follows WHERE follower_id = ? AND target_user_id = ?',
    args: [followerId, target]
  });
  if (already.rows.length > 0) {
    await db.execute({
      sql: 'DELETE FROM telebey_community_follows WHERE follower_id = ? AND target_user_id = ?',
      args: [followerId, target]
    });
    return { following: false };
  }
  await db.execute({
    sql: 'INSERT INTO telebey_community_follows (follower_id, target_user_id, created_at) VALUES (?, ?, ?)',
    args: [followerId, target, new Date().toISOString()]
  });
  return { following: true };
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
      { sql: 'DELETE FROM telebey_community_poll_votes WHERE post_id = ?', args: [postId] },
      { sql: 'DELETE FROM telebey_community_reports WHERE post_id = ?', args: [postId] },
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
    image: String(r.image ?? '/products/phone-z1.svg'),
    isActive: Number(r.is_active ?? 1) === 1,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at)
  };
}

export async function listProducts(includeInactive = false): Promise<StoreProduct[]> {
  if (!includeInactive) {
    const active = await cached('products:active', 30_000, async () => {
      const db = await ensureReady();
      const res = await db.execute('SELECT * FROM telebey_products WHERE is_active = 1 ORDER BY created_at ASC');
      return res.rows.map(rowToProduct);
    });
    return structuredClone(active);
  }
  const db = await ensureReady();
  const res = await db.execute('SELECT * FROM telebey_products ORDER BY created_at ASC');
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
      String(input.image || '/products/phone-z1.svg').trim(),
      input.isActive === false ? 0 : 1,
      now,
      now
    ]
  });

  invalidateCache('products:');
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

  invalidateCache('products:');
  await logAudit(actor, 'UPDATE_PRODUCT', id, `Updated product ${input.name ?? ex.name}`);
  const next = await db.execute({ sql: 'SELECT * FROM telebey_products WHERE id = ?', args: [id] });
  return rowToProduct(next.rows[0]);
}

export async function deleteProduct(id: string, actor = 'admin'): Promise<boolean> {
  const db = await ensureReady();
  const res = await db.execute({ sql: 'DELETE FROM telebey_products WHERE id = ?', args: [id] });
  if (res.rowsAffected > 0) {
    invalidateCache('products:');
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
  if (!includeInactive) {
    const active = await cached('stores:active', 30_000, async () => {
      const db = await ensureReady();
      const res = await db.execute('SELECT * FROM telebey_stores WHERE is_active = 1 ORDER BY created_at ASC');
      return res.rows.map(rowToStore);
    });
    return structuredClone(active);
  }
  const db = await ensureReady();
  const res = await db.execute('SELECT * FROM telebey_stores ORDER BY created_at ASC');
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

  invalidateCache('stores:');
  await logAudit(actor, 'CREATE_STORE', id, `Added store ${name} (${input.city ?? ''})`);
  const row = await db.execute({ sql: 'SELECT * FROM telebey_stores WHERE id = ?', args: [id] });
  return rowToStore(row.rows[0]);
}

export async function deleteStore(id: string, actor = 'admin'): Promise<boolean> {
  const db = await ensureReady();
  const res = await db.execute({ sql: 'DELETE FROM telebey_stores WHERE id = ?', args: [id] });
  if (res.rowsAffected > 0) {
    invalidateCache('stores:');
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
    account: r.user_id ? { email: String(r.account_email || r.email), sure: Number(r.account_sure) === 1 } : null,
    name: String(r.name),
    email: String(r.email),
    subject: String(r.subject),
    message: String(r.message),
    status: (String(r.status) as SupportMessage['status']) || 'open',
    createdAt: String(r.created_at)
  };
}

/** The latest ones, or those of one member. Only what somebody sent while signed in is theirs: anybody can type an email address. */
export async function listMessages(userId?: string): Promise<SupportMessage[]> {
  const db = await ensureReady();
  const res = userId === undefined
    ? await db.execute('SELECT * FROM telebey_messages ORDER BY created_at DESC LIMIT 100')
    : await db.execute({ sql: 'SELECT * FROM telebey_messages WHERE user_id = ? ORDER BY created_at DESC LIMIT 100', args: [userId] });
  return res.rows.map(rowToMessage);
}

/** Names and subjects stay on one line, so nobody can make them look like something else. */
const line = (text: string): string => String(text ?? '').replace(/[\s\x00-\x1f\x7f]+/g, ' ').trim();

export async function createMessage(input: {
  kind?: SupportMessage['kind'];
  /** Whoever is signed in. */
  user: Member | null;
  name: string;
  email: string;
  subject: string;
  message: string;
}): Promise<SupportMessage> {
  const db = await ensureReady();
  const name = line(input.name);
  const email = line(input.email);
  const subject = line(input.subject);
  const message = String(input.message ?? '').trim();
  if (!name || !email || !subject || !message) {
    throw new Error('Name, email, subject, and message are required.');
  }
  if (name.length > 100 || subject.length > 200 || message.length > 5000) throw new Error('That is too long. Make it a bit shorter.');
  if (email.length > 200 || !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/.test(email)) throw new Error('Enter your full email address.');
  const id = `msg-${randomUUID().slice(0, 8)}`;
  const kind = input.kind ?? 'support';
  const now = new Date().toISOString();

  await db.execute({
    sql: `INSERT INTO telebey_messages (id, kind, user_id, account_email, account_sure, name, email, subject, message, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)`,
    args: [id, kind, input.user?.id ?? null, input.user?.email ?? '', input.user?.sure ? 1 : 0, name, email, subject, message, now]
  });

  // Without signing in anybody can type any address, so then the log doesn't name one.
  await logAudit(input.user?.email ?? 'visitor', kind === 'homenet' ? 'HOMENET_REQUEST' : kind === 'delete' ? 'ASK_DELETE_ACCOUNT' : 'SUPPORT_MESSAGE', id, subject);
  const row = await db.execute({ sql: 'SELECT * FROM telebey_messages WHERE id = ?', args: [id] });
  return rowToMessage(row.rows[0]);
}

/** Members who asked to delete their account. Only the account route makes these, so they always come from the signed-in person. */
export async function deleteRequests(): Promise<SupportMessage[]> {
  const db = await ensureReady();
  return (await db.execute("SELECT * FROM telebey_messages WHERE kind = 'delete' AND status != 'resolved' ORDER BY created_at")).rows.map(rowToMessage);
}

/** Asking twice gives the same request. */
export async function askToDelete(user: Member & { displayName: string }): Promise<SupportMessage> {
  const open = (await deleteRequests()).find((m) => m.userId === user.id);
  return open ?? createMessage({
    kind: 'delete', user, name: user.displayName || user.email, email: user.email,
    subject: 'Delete my account', message: 'Please delete my Telebey account and all my personal data.'
  });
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
  if (!includeInactive) {
    const active = await cached('countries:active', 60_000, async () => {
      const db = await ensureReady();
      const res = await db.execute('SELECT * FROM telebey_countries WHERE is_active = 1 ORDER BY row_group ASC, name ASC');
      return res.rows.map((r) => ({
        id: String(r.id),
        name: String(r.name),
        flag: String(r.flag ?? '🌍'),
        rowGroup: Number(r.row_group ?? 1),
        isActive: Number(r.is_active ?? 1) === 1,
        createdAt: String(r.created_at)
      }));
    });
    return structuredClone(active);
  }
  const db = await ensureReady();
  const res = await db.execute('SELECT * FROM telebey_countries ORDER BY row_group ASC, name ASC');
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

  invalidateCache('countries:');
  await logAudit(actor, 'CREATE_COUNTRY', id, `Added supported country ${name}`);
  return { id, name, flag, rowGroup, isActive: true, createdAt: now };
}

export async function deleteCountry(id: string, actor = 'admin'): Promise<boolean> {
  const db = await ensureReady();
  const res = await db.execute({ sql: 'DELETE FROM telebey_countries WHERE id = ?', args: [id] });
  if (res.rowsAffected > 0) {
    invalidateCache('countries:');
    await logAudit(actor, 'DELETE_COUNTRY', id, `Removed supported country ${id}`);
    return true;
  }
  return false;
}
