import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { ensureSiteSchema, getTurso, isTursoConfigured } from './turso';
import type { UserProfile } from '@arabicdiraco/sdk';

const scrypt = promisify(scryptCallback);
const SESSION_DAYS = 30;

export class SiteAuthError extends Error {
  constructor(
    message: string,
    public readonly status = 400
  ) {
    super(message);
    this.name = 'SiteAuthError';
  }
}

export interface SiteUserRow {
  id: string;
  email: string;
  username: string;
  display_name: string;
  password_hash: string;
  avatar_url: string | null;
  bio: string | null;
  email_confirmed: number;
  created_at: string;
}

export function toUserProfile(row: SiteUserRow): UserProfile {
  return {
    id: row.id,
    email: row.email,
    username: row.username,
    displayName: row.display_name,
    role: 'User',
    avatarUrl: row.avatar_url || undefined,
    bio: row.bio || undefined,
    isEmailVerified: row.email_confirmed === 1,
    createdAtUtc: row.created_at,
    followerCount: 0,
    followingCount: 0,
    isCreator: false
  };
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = (await scrypt(password, salt, 64)) as Buffer;
  return `scrypt:${salt.toString('hex')}:${key.toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, saltHex, hashHex] = stored.split(':');
  if (scheme !== 'scrypt' || !saltHex || !hashHex) return false;
  const salt = Buffer.from(saltHex, 'hex');
  const expected = Buffer.from(hashHex, 'hex');
  const actual = (await scrypt(password, salt, 64)) as Buffer;
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function requireTurso() {
  if (!isTursoConfigured()) {
    throw new SiteAuthError('Site login is not configured.', 503);
  }
}

export async function registerSiteUser(input: {
  email: string;
  username: string;
  password: string;
  displayName: string;
}): Promise<{ user: UserProfile; sessionToken: string }> {
  requireTurso();
  await ensureSiteSchema();

  const email = input.email.trim().toLowerCase();
  const username = input.username.trim().toLowerCase();
  const displayName = input.displayName.trim() || username;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new SiteAuthError('Enter a valid email address.');
  }
  if (!/^[a-z0-9_]{3,32}$/.test(username)) {
    throw new SiteAuthError('Username must be 3–32 letters, numbers, or underscores.');
  }
  if (input.password.length < 8) {
    throw new SiteAuthError('Password must be at least 8 characters.');
  }

  const db = getTurso();
  const existing = await db.execute({
    sql: 'SELECT id FROM site_users WHERE email = ? OR username = ? LIMIT 1',
    args: [email, username]
  });
  if (existing.rows.length > 0) {
    throw new SiteAuthError('That email or username is already in use.');
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await db.execute({
    sql: `INSERT INTO site_users (id, email, username, display_name, password_hash, email_confirmed, created_at)
          VALUES (?, ?, ?, ?, ?, 1, ?)`,
    args: [id, email, username, displayName, await hashPassword(input.password), now]
  });

  const sessionToken = await createSession(id);
  const user = await getUserById(id);
  if (!user) throw new SiteAuthError('Could not create the account.', 500);
  return { user: toUserProfile(user), sessionToken };
}

export async function loginSiteUser(emailOrUsername: string, password: string): Promise<{ user: UserProfile; sessionToken: string }> {
  requireTurso();
  await ensureSiteSchema();

  const identifier = emailOrUsername.trim().toLowerCase();
  const db = getTurso();
  const result = await db.execute({
    sql: 'SELECT * FROM site_users WHERE email = ? OR username = ? LIMIT 1',
    args: [identifier, identifier]
  });
  const row = result.rows[0] as unknown as SiteUserRow | undefined;
  if (!row || !(await verifyPassword(password, row.password_hash))) {
    throw new SiteAuthError('Invalid email/username or password.', 401);
  }

  const sessionToken = await createSession(row.id);
  return { user: toUserProfile(row), sessionToken };
}

export async function getUserBySession(sessionToken: string): Promise<UserProfile | null> {
  if (!isTursoConfigured() || !sessionToken) return null;
  await ensureSiteSchema();

  const db = getTurso();
  const result = await db.execute({
    sql: `SELECT u.* FROM site_users u
          INNER JOIN site_sessions s ON s.user_id = u.id
          WHERE s.token_hash = ? AND s.expires_at > ?
          LIMIT 1`,
    args: [hashToken(sessionToken), new Date().toISOString()]
  });
  const row = result.rows[0] as unknown as SiteUserRow | undefined;
  return row ? toUserProfile(row) : null;
}

export async function logoutSession(sessionToken: string | undefined): Promise<void> {
  if (!sessionToken || !isTursoConfigured()) return;
  await ensureSiteSchema();
  const db = getTurso();
  await db.execute({
    sql: 'DELETE FROM site_sessions WHERE token_hash = ?',
    args: [hashToken(sessionToken)]
  });
}

export async function updateSiteProfile(
  userId: string,
  input: { displayName?: string; bio?: string; avatarUrl?: string }
): Promise<UserProfile> {
  requireTurso();
  await ensureSiteSchema();
  const db = getTurso();
  await db.execute({
    sql: `UPDATE site_users
          SET display_name = COALESCE(?, display_name),
              bio = COALESCE(?, bio),
              avatar_url = COALESCE(?, avatar_url),
              updated_at = ?
          WHERE id = ?`,
    args: [
      input.displayName?.trim() || null,
      input.bio ?? null,
      input.avatarUrl ?? null,
      new Date().toISOString(),
      userId
    ]
  });
  const user = await getUserById(userId);
  if (!user) throw new SiteAuthError('User not found.', 404);
  return toUserProfile(user);
}

export async function getSitePreferences(userId: string) {
  requireTurso();
  await ensureSiteSchema();
  const db = getTurso();
  const result = await db.execute({
    sql: 'SELECT autoplay_media, personalized_recommendations FROM site_preferences WHERE user_id = ?',
    args: [userId]
  });
  const row = result.rows[0] as { autoplay_media: number; personalized_recommendations: number } | undefined;
  return {
    autoplayMedia: row ? row.autoplay_media === 1 : true,
    personalizedRecommendations: row ? row.personalized_recommendations === 1 : true
  };
}

export async function updateSitePreferences(
  userId: string,
  input: { autoplayMedia: boolean; personalizedRecommendations: boolean }
): Promise<void> {
  requireTurso();
  await ensureSiteSchema();
  const db = getTurso();
  await db.execute({
    sql: `INSERT INTO site_preferences (user_id, autoplay_media, personalized_recommendations)
          VALUES (?, ?, ?)
          ON CONFLICT(user_id) DO UPDATE SET
            autoplay_media = excluded.autoplay_media,
            personalized_recommendations = excluded.personalized_recommendations`,
    args: [userId, input.autoplayMedia ? 1 : 0, input.personalizedRecommendations ? 1 : 0]
  });
}

export async function revokeOtherSessions(userId: string, currentToken: string): Promise<void> {
  requireTurso();
  await ensureSiteSchema();
  const db = getTurso();
  await db.execute({
    sql: 'DELETE FROM site_sessions WHERE user_id = ? AND token_hash != ?',
    args: [userId, hashToken(currentToken)]
  });
}

async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const db = getTurso();
  await db.execute({
    sql: `INSERT INTO site_sessions (id, user_id, token_hash, expires_at, created_at)
          VALUES (?, ?, ?, ?, ?)`,
    args: [crypto.randomUUID(), userId, hashToken(token), expires, new Date().toISOString()]
  });
  return token;
}

async function getUserById(id: string): Promise<SiteUserRow | null> {
  const db = getTurso();
  const result = await db.execute({
    sql: 'SELECT * FROM site_users WHERE id = ? LIMIT 1',
    args: [id]
  });
  return (result.rows[0] as unknown as SiteUserRow) || null;
}

export function sessionCookieOptions() {
  return {
    path: '/',
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: String(process.env.PUBLIC_ARABICDIRACO_API_URL || '').startsWith('https:'),
    maxAge: SESSION_DAYS * 24 * 60 * 60
  };
}
