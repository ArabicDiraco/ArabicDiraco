import { MEMBER_STYLE, parseHomeStyle, type HomeStyle } from '$lib/homeStyle';
import { ART } from './artwork';
import { currentSettings } from './settingsStore';
import { BAD_WORDS, hasBadWords } from './badWords';
import {
  createLead,
  dbClient,
  ensureHomeNetSchema,
  getPropertyFor,
  listProperties,
  makeId
} from './homenetStore';
import { deletePhotos } from './uploads';

/**
 * Member accounts: profiles, chat, blocking and home page styles.
 *
 * Members sign in with AUTHENTIC. Their AUTHENTIC id stays in `homenet_profiles.user_id` and is never sent to
 * another visitor; everything else refers to the profile's own random id.
 */

export type ProfileKind = 'buyer' | 'seller' | 'agent';
export const PROFILE_KINDS: ProfileKind[] = ['buyer', 'seller', 'agent'];

export interface Profile {
  id: string;
  kind: ProfileKind;
  displayName: string;
  bio: string;
  phone: string;
  avatarUrl: string;
  agency: string;
  licenceNo: string;
  homeStyle: HomeStyle;
  createdAt: string;
  /** Advisor page of this member: null when not an agent, `verified` once Admin approved it. */
  agent: { id: string; verified: boolean } | null;
  /** Closed by Admin. */
  banned: boolean;
}

export type PublicProfile = Pick<Profile, 'id' | 'kind' | 'displayName' | 'bio' | 'phone' | 'avatarUrl' | 'createdAt'> & {
  theme: HomeStyle['theme'];
};

type Row = Record<string, unknown>;
const DEFAULT_AVATAR = ART.person;

async function rows(sql: string, args: (string | number | null)[] = []): Promise<Row[]> {
  await ensureHomeNetSchema();
  const res = await dbClient().execute({ sql, args });
  return res.rows as unknown as Row[];
}

function parseJson(raw: unknown): unknown {
  try {
    return JSON.parse(String(raw || '{}'));
  } catch {
    return {};
  }
}

const PROFILE_SQL = `SELECT p.*, a.id AS agent_id, a.verified AS agent_verified
  FROM homenet_profiles p LEFT JOIN homenet_agents a ON a.profile_id = p.id AND p.kind = 'agent'`;

/** Members who did not choose a style get the site's own, with their saved homes and searches on top. */
function memberStyle(): HomeStyle {
  const { style } = currentSettings();
  const own = MEMBER_STYLE.sections.filter((s) => s === 'saved' || s === 'searches');
  return { ...style, sections: [...new Set([...own, ...style.sections])] };
}

function rowToProfile(row: Row): Profile {
  const kind = String(row.kind) as ProfileKind;
  return {
    id: String(row.id),
    kind: PROFILE_KINDS.includes(kind) ? kind : 'buyer',
    displayName: String(row.display_name),
    bio: String(row.bio || ''),
    phone: String(row.phone || ''),
    avatarUrl: String(row.avatar_url || '') || DEFAULT_AVATAR,
    agency: String(row.agency || ''),
    licenceNo: String(row.licence_no || ''),
    homeStyle: parseHomeStyle(parseJson(row.home_json), memberStyle()),
    createdAt: String(row.created_at),
    agent: row.agent_id ? { id: String(row.agent_id), verified: Boolean(row.agent_verified) } : null,
    banned: Boolean(row.banned)
  };
}

// ---------- Profiles ----------

/** The signed-in member's profile, made on their first visit. */
export async function getOwnProfile(user: App.SessionUser): Promise<Profile> {
  const found = await rows(`${PROFILE_SQL} WHERE p.user_id = ?`, [user.id]);
  if (found[0]) return rowToProfile(found[0]);
  await rows(
    `INSERT OR IGNORE INTO homenet_profiles (id, user_id, display_name, created_at) VALUES (?, ?, ?, ?)`,
    [makeId('mbr'), user.id, user.displayName.slice(0, 60), new Date().toISOString()]
  );
  return rowToProfile((await rows(`${PROFILE_SQL} WHERE p.user_id = ?`, [user.id]))[0]);
}

export async function getPublicProfile(id: string): Promise<PublicProfile | null> {
  const row = (await rows(`${PROFILE_SQL} WHERE p.id = ?`, [id]))[0];
  if (!row) return null;
  const { kind, displayName, bio, phone, avatarUrl, createdAt, homeStyle } = rowToProfile(row);
  return { id, kind, displayName, bio, phone, avatarUrl, createdAt, theme: homeStyle.theme };
}

export async function saveProfile(
  user: App.SessionUser,
  input: Pick<Profile, 'kind' | 'displayName' | 'bio' | 'phone' | 'agency' | 'licenceNo'> & { avatarUrl?: string }
): Promise<Profile> {
  const before = await getOwnProfile(user);
  const avatarUrl = input.avatarUrl || (before.avatarUrl === DEFAULT_AVATAR ? '' : before.avatarUrl);
  await rows(
    `UPDATE homenet_profiles
     SET kind = ?, display_name = ?, bio = ?, phone = ?, agency = ?, licence_no = ?, avatar_url = ? WHERE id = ?`,
    [input.kind, input.displayName, input.bio, input.phone, input.agency, input.licenceNo, avatarUrl, before.id]
  );

  const agentRow = (await rows('SELECT * FROM homenet_agents WHERE profile_id = ?', [before.id]))[0];
  if (input.kind === 'agent') {
    const agentAvatar = avatarUrl || DEFAULT_AVATAR;
    if (!agentRow) {
      await rows(
        `INSERT INTO homenet_agents
         (id, name, agency, role, phone, email, city, bio, avatar_url, rating, verified, created_at, profile_id, licence_no)
         VALUES (?, ?, ?, 'Property Advisor', ?, '', 'Dubai', ?, ?, 0, 0, ?, ?, ?)`,
        [makeId('agt'), input.displayName, input.agency, input.phone, input.bio, agentAvatar, new Date().toISOString(), before.id, input.licenceNo]
      );
    } else {
      // What Admin checked is the name, agency and licence: changing one of them needs a new approval.
      const stillVerified =
        Boolean(agentRow.verified) &&
        before.kind === 'agent' &&
        agentRow.name === input.displayName &&
        agentRow.agency === input.agency &&
        agentRow.licence_no === input.licenceNo;
      await rows(
        `UPDATE homenet_agents
         SET name = ?, agency = ?, phone = ?, bio = ?, avatar_url = ?, licence_no = ?, verified = ? WHERE id = ?`,
        [input.displayName, input.agency, input.phone, input.bio, agentAvatar, input.licenceNo, stillVerified ? 1 : 0, String(agentRow.id)]
      );
    }
    await rows(
      `UPDATE homenet_properties SET agent_id = (SELECT id FROM homenet_agents WHERE profile_id = ?1) WHERE owner_id = ?1`,
      [before.id]
    );
  } else if (agentRow) {
    const agentId = String(agentRow.id);
    await rows('UPDATE homenet_agents SET verified = 0 WHERE id = ?', [agentId]);
    await rows('UPDATE homenet_properties SET agent_id = NULL WHERE agent_id = ? AND owner_id = ?', [agentId, before.id]);
  }
  return getOwnProfile(user);
}

/** `null` goes back to the site's own style. */
export async function saveHomeStyle(profileId: string, style: HomeStyle | null): Promise<void> {
  await rows('UPDATE homenet_profiles SET home_json = ? WHERE id = ?', [JSON.stringify(style ?? {}), profileId]);
}

// ---------- Leaving, reports and closed accounts ----------

/** Removes a member with everything they placed or wrote. The AUTHENTIC account itself is not HomeNet's to remove. */
export async function deleteAccount(user: App.SessionUser, profile: Profile): Promise<void> {
  const own = await listProperties({ ownerId: profile.id, includeAllStatuses: true });
  const homes = 'SELECT id FROM homenet_properties WHERE owner_id = ?1';
  const chats = 'SELECT id FROM homenet_conversations WHERE buyer_id = ?1 OR seller_id = ?1';
  const me = [profile.id];
  // All or nothing: a half removed member could not try again.
  await dbClient().batch(
    [
      { sql: `DELETE FROM homenet_favorites WHERE property_id IN (${homes})`, args: me },
      { sql: `DELETE FROM homenet_leads WHERE property_id IN (${homes})`, args: me },
      { sql: 'DELETE FROM homenet_properties WHERE owner_id = ?1', args: me },
      { sql: `DELETE FROM homenet_messages WHERE conversation_id IN (${chats})`, args: me },
      { sql: 'DELETE FROM homenet_conversations WHERE buyer_id = ?1 OR seller_id = ?1', args: me },
      { sql: 'DELETE FROM homenet_blocks WHERE blocker_id = ?1 OR blocked_id = ?1', args: me },
      { sql: 'UPDATE homenet_properties SET agent_id = NULL WHERE agent_id IN (SELECT id FROM homenet_agents WHERE profile_id = ?1)', args: me },
      { sql: 'DELETE FROM homenet_agents WHERE profile_id = ?1', args: me },
      { sql: 'DELETE FROM homenet_favorites WHERE user_id = ?1', args: [user.id] },
      { sql: 'DELETE FROM homenet_saved_searches WHERE user_id = ?1', args: [user.id] },
      { sql: 'DELETE FROM homenet_leads WHERE lower(email) = ?1 AND reported_id IS NULL', args: [user.email.toLowerCase()] },
      { sql: 'DELETE FROM homenet_profiles WHERE id = ?1', args: me }
    ],
    'write'
  );
  await deletePhotos([profile.avatarUrl, ...own.flatMap((p) => p.images)]);
}

/** Closes the account of a member and takes their homes offline. Once it is open again, HomeNet checks each home anew. */
export async function setBanned(id: string, banned: boolean): Promise<boolean> {
  if (!(await getPublicProfile(id))) return false;
  await rows('UPDATE homenet_profiles SET banned = ? WHERE id = ?', [banned ? 1 : 0, id]);
  if (banned) {
    await rows("UPDATE homenet_properties SET status = 'pending' WHERE owner_id = ? AND status = 'active'", [id]);
    await rows("UPDATE homenet_properties SET review = 'waiting' WHERE owner_id = ? AND review = 'approved'", [id]);
    await rows('UPDATE homenet_agents SET verified = 0 WHERE profile_id = ?', [id]);
  }
  return true;
}

/** Puts a report in front of Admin. False when what it is about does not exist, or is not theirs to see. */
export async function sendReport(
  me: Profile | null,
  email: string,
  report: { about: string; id: string; reason: string; note: string }
): Promise<boolean> {
  let title = '';
  let member: string | null = null;
  let proof = '';
  if (report.about === 'home') {
    const home = await getPropertyFor(report.id, me?.id);
    if (!home) return false;
    title = `home "${home.title}"`;
    member = home.ownerId ?? null;
    proof = `/properties/${home.slug}`;
  } else if (report.about === 'member') {
    const person = await getPublicProfile(report.id);
    if (!person) return false;
    title = `member "${person.displayName}"`;
    member = person.id;
    proof = `/sellers/${person.id}`;
  } else if (report.about === 'chat' && me) {
    const chat = await openConversation(me.id, report.id);
    if (!chat) return false;
    title = `chat with "${chat.conversation.other.displayName}"`;
    member = chat.conversation.other.id;
    proof = chat.messages
      .slice(-10)
      .map((m) => `${m.mine ? 'Reporter' : 'Reported'}: ${m.body.slice(0, 300)}`)
      .join('\n');
  } else return false;
  // Without a property id: the owner of a home sees the requests for it, and must not see who reported them.
  await createLead({
    propertyTitle: `Report: ${title}`,
    name: me?.displayName ?? 'Visitor',
    email,
    message: [report.reason, report.note, proof].filter(Boolean).join('\n'),
    reportedId: member
  });
  return true;
}

// ---------- Blocking ----------

export async function listBlockedIds(profileId: string): Promise<string[]> {
  return (await rows('SELECT blocked_id FROM homenet_blocks WHERE blocker_id = ?', [profileId])).map((r) => String(r.blocked_id));
}

export async function listBlocked(profileId: string): Promise<{ id: string; displayName: string; avatarUrl: string }[]> {
  const found = await rows(
    `SELECT p.id, p.display_name, p.avatar_url FROM homenet_blocks b
     JOIN homenet_profiles p ON p.id = b.blocked_id WHERE b.blocker_id = ? ORDER BY b.created_at DESC`,
    [profileId]
  );
  return found.map((r) => ({
    id: String(r.id),
    displayName: String(r.display_name),
    avatarUrl: String(r.avatar_url || '') || DEFAULT_AVATAR
  }));
}

export async function setBlocked(profileId: string, otherId: string, blocked: boolean): Promise<void> {
  if (profileId === otherId) return;
  if (blocked) {
    await rows('INSERT OR IGNORE INTO homenet_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)', [
      profileId,
      otherId,
      new Date().toISOString()
    ]);
  } else {
    await rows('DELETE FROM homenet_blocks WHERE blocker_id = ? AND blocked_id = ?', [profileId, otherId]);
  }
}

/** Neither side can write once one of them has blocked the other. */
async function isBlockedEitherWay(a: string, b: string): Promise<boolean> {
  const found = await rows(
    `SELECT 1 FROM homenet_blocks
     WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?) LIMIT 1`,
    [a, b, b, a]
  );
  return found.length > 0;
}

// ---------- Chat ----------

export const MESSAGE_MAX = 2000;
const MESSAGES_PER_MINUTE = 15;
const NEW_CHATS_PER_DAY = 20;

export type SendResult =
  | { ok: true; conversationId: string }
  | { ok: false; reason: 'empty' | 'too_long' | 'blocked' | 'too_fast' | 'not_found' | 'words' };

export interface ConversationSummary {
  id: string;
  propertyId: string;
  propertyTitle: string;
  other: { id: string; displayName: string; avatarUrl: string };
  lastMessage: string;
  lastFromMe: boolean;
  lastMessageAt: string;
  unread: number;
}

export interface ChatMessage {
  id: string;
  mine: boolean;
  body: string;
  createdAt: string;
}

const CONVERSATION_SQL = `
  SELECT c.*, o.id AS other_id, o.display_name AS other_name, o.avatar_url AS other_avatar,
    (SELECT body FROM homenet_messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC, m.rowid DESC LIMIT 1) AS last_body,
    (SELECT sender_id FROM homenet_messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC, m.rowid DESC LIMIT 1) AS last_sender,
    (SELECT COUNT(*) FROM homenet_messages m WHERE m.conversation_id = c.id AND m.sender_id <> ?1
      AND m.created_at > CASE WHEN c.buyer_id = ?1 THEN c.buyer_read_at ELSE c.seller_read_at END) AS unread
  FROM homenet_conversations c
  JOIN homenet_profiles o ON o.id = CASE WHEN c.buyer_id = ?1 THEN c.seller_id ELSE c.buyer_id END
  WHERE (c.buyer_id = ?1 OR c.seller_id = ?1)`;

function rowToConversation(row: Row, me: string): ConversationSummary {
  return {
    id: String(row.id),
    propertyId: String(row.property_id),
    propertyTitle: String(row.property_title),
    other: {
      id: String(row.other_id),
      displayName: String(row.other_name),
      avatarUrl: String(row.other_avatar || '') || DEFAULT_AVATAR
    },
    lastMessage: String(row.last_body ?? ''),
    lastFromMe: row.last_sender === me,
    lastMessageAt: String(row.last_message_at),
    unread: Number(row.unread ?? 0)
  };
}

/** Conversations of a member, newest first, without the people they blocked. */
export async function listConversations(me: string): Promise<ConversationSummary[]> {
  const found = await rows(
    `${CONVERSATION_SQL} AND o.id NOT IN (SELECT blocked_id FROM homenet_blocks WHERE blocker_id = ?1)
     ORDER BY c.last_message_at DESC LIMIT 200`,
    [me]
  );
  return found.map((r) => rowToConversation(r, me));
}

export async function countUnread(me: string): Promise<number> {
  return (await listConversations(me)).reduce((sum, c) => sum + c.unread, 0);
}

/** One conversation with its messages, marked as read; null when this member is not part of it. */
export async function openConversation(
  me: string,
  id: string
): Promise<{ conversation: ConversationSummary; messages: ChatMessage[]; blockedByMe: boolean } | null> {
  const row = (await rows(`${CONVERSATION_SQL} AND c.id = ?2`, [me, id]))[0];
  if (!row) return null;
  const conversation = rowToConversation(row, me);
  const found = await rows(
    `SELECT * FROM (SELECT *, rowid AS n FROM homenet_messages WHERE conversation_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 300)
     ORDER BY created_at, n`,
    [id]
  );
  const newest = found[found.length - 1];
  if (conversation.unread > 0 && newest) {
    const column = row.buyer_id === me ? 'buyer_read_at' : 'seller_read_at';
    await rows(`UPDATE homenet_conversations SET ${column} = ? WHERE id = ?`, [String(newest.created_at), id]);
  }
  return {
    conversation,
    messages: found.map((m) => ({
      id: String(m.id),
      mine: m.sender_id === me,
      body: String(m.body),
      createdAt: String(m.created_at)
    })),
    blockedByMe: (await listBlockedIds(me)).includes(conversation.other.id)
  };
}

async function addMessage(me: string, conversationId: string, body: string): Promise<void> {
  const now = new Date().toISOString();
  await rows('INSERT INTO homenet_messages (id, conversation_id, sender_id, body, created_at) VALUES (?, ?, ?, ?, ?)', [
    makeId('msg'),
    conversationId,
    me,
    body,
    now
  ]);
  await rows('UPDATE homenet_conversations SET last_message_at = ? WHERE id = ?', [now, conversationId]);
}

async function checkMessage(me: string, other: string, body: string): Promise<SendResult | null> {
  if (!body) return { ok: false, reason: 'empty' };
  if (body.length > MESSAGE_MAX) return { ok: false, reason: 'too_long' };
  if (hasBadWords(body)) return { ok: false, reason: 'words' };
  if (await isBlockedEitherWay(me, other)) return { ok: false, reason: 'blocked' };
  const since = new Date(Date.now() - 60_000).toISOString();
  const recent = await rows('SELECT COUNT(*) AS n FROM homenet_messages WHERE sender_id = ? AND created_at > ?', [me, since]);
  return Number(recent[0].n) >= MESSAGES_PER_MINUTE ? { ok: false, reason: 'too_fast' } : null;
}

export async function sendMessage(me: string, conversationId: string, text: string): Promise<SendResult> {
  const row = (await rows(`${CONVERSATION_SQL} AND c.id = ?2`, [me, conversationId]))[0];
  if (!row) return { ok: false, reason: 'not_found' };
  const body = text.trim();
  const problem = await checkMessage(me, String(row.other_id), body);
  if (problem) return problem;
  await addMessage(me, conversationId, body);
  return { ok: true, conversationId };
}

/** First message about a listing; continues the existing conversation of these two when there is one. */
export async function startConversation(
  me: string,
  property: { id: string; title: string },
  other: string,
  text: string
): Promise<SendResult> {
  if (me === other) return { ok: false, reason: 'not_found' };
  const body = text.trim();
  const problem = await checkMessage(me, other, body);
  if (problem) return problem;

  const find = () =>
    rows(
      `SELECT id FROM homenet_conversations
       WHERE property_id = ?1 AND ((buyer_id = ?2 AND seller_id = ?3) OR (buyer_id = ?3 AND seller_id = ?2))`,
      [property.id, me, other]
    );
  let conversationId = (await find())[0]?.id;
  if (!conversationId) {
    const since = new Date(Date.now() - 86_400_000).toISOString();
    const started = await rows(
      `SELECT COUNT(*) AS n FROM homenet_conversations c WHERE c.buyer_id = ?1
       AND (SELECT MIN(created_at) FROM homenet_messages m WHERE m.conversation_id = c.id) > ?2`,
      [me, since]
    );
    if (Number(started[0].n) >= NEW_CHATS_PER_DAY) return { ok: false, reason: 'too_fast' };
    await rows(
      `INSERT OR IGNORE INTO homenet_conversations (id, property_id, property_title, buyer_id, seller_id, last_message_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [makeId('cnv'), property.id, property.title, me, other, new Date().toISOString()]
    );
    conversationId = (await find())[0].id;
  }
  await addMessage(me, String(conversationId), body);
  return { ok: true, conversationId: String(conversationId) };
}

/** English text (also the translation key) for a message that was not sent. */
export function sendProblem(reason: Exclude<SendResult, { ok: true }>['reason']): string {
  return {
    empty: 'Write a message first.',
    too_long: 'This message is too long.',
    blocked: 'You cannot send messages in this conversation.',
    too_fast: 'You are sending messages too quickly. Please wait a moment.',
    not_found: 'This conversation does not exist.',
    words: BAD_WORDS
  }[reason];
}
