import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';
import type { Client, Row } from '@libsql/client';
import { openDb } from './db';
import { seal, unseal } from './vault';
import { getExplorerRecord, getExplorerStatus, type ExplorerStatus } from './chatscan';

const CHATSCAN_URL = (process.env.CHATSCAN_INTERNAL_URL || 'http://127.0.0.1:3010').replace(/\/+$/, '');
const CHATSCAN_INGEST_KEY = process.env.CHATSCAN_INGEST_KEY?.trim() || '';
const DM_KEY_PURPOSE = 'telechain-community-dm-key';

let ready: Promise<void> | null = null;

async function ensureDmTables(db: Client): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await db.batch(
        [
          `CREATE TABLE IF NOT EXISTS telebey_community_dm_conversations (
            id TEXT PRIMARY KEY,
            user_a TEXT NOT NULL,
            user_b TEXT NOT NULL,
            user_a_name TEXT NOT NULL DEFAULT '',
            user_b_name TEXT NOT NULL DEFAULT '',
            channel_hash TEXT NOT NULL,
            last_message_at TEXT NOT NULL,
            created_at TEXT NOT NULL
          )`,
          `CREATE TABLE IF NOT EXISTS telebey_community_dm_messages (
            id TEXT PRIMARY KEY,
            conversation_id TEXT NOT NULL,
            sender_id TEXT NOT NULL,
            sender_name TEXT NOT NULL DEFAULT '',
            recipient_id TEXT NOT NULL,
            recipient_name TEXT NOT NULL DEFAULT '',
            envelope_hex TEXT NOT NULL,
            key_sealed TEXT NOT NULL,
            ciphertext_hash TEXT NOT NULL,
            ciphertext_size INTEGER NOT NULL,
            protocol TEXT NOT NULL DEFAULT 'C7',
            channel_hash TEXT NOT NULL,
            chain_ref TEXT NOT NULL,
            chain_hash TEXT NOT NULL,
            chain_record_id INTEGER NOT NULL DEFAULT 0,
            chain_status TEXT NOT NULL DEFAULT 'pending',
            block_height INTEGER,
            commitment TEXT NOT NULL DEFAULT '',
            explorer_url TEXT NOT NULL,
            created_at TEXT NOT NULL
          )`,
          'CREATE INDEX IF NOT EXISTS idx_dm_conv_users ON telebey_community_dm_conversations (user_a, user_b)',
          'CREATE INDEX IF NOT EXISTS idx_dm_conv_last ON telebey_community_dm_conversations (last_message_at DESC)',
          'CREATE INDEX IF NOT EXISTS idx_dm_msg_conv ON telebey_community_dm_messages (conversation_id, created_at ASC)'
        ],
        'write'
      );
    })().catch((err) => {
      ready = null;
      throw err;
    });
  }
  await ready;
}

function publicFirstName(name: string): string {
  const first = String(name || '')
    .split(/[^\p{L}\p{N}]+/u)
    .find((part) => part.length > 1);
  return first ? first[0].toUpperCase() + first.slice(1, 24) : 'Member';
}

export function deterministicConversationId(userOne: string, userTwo: string): {
  id: string;
  userA: string;
  userB: string;
  channelHash: string;
} {
  const [userA, userB] = [userOne, userTwo].sort((a, b) => a.localeCompare(b));
  const raw = `telechain:dm:${userA}:${userB}`;
  const id = `dm_${createHash('sha256').update(raw).digest('hex').slice(0, 24)}`;
  const channelHash = createHash('sha256').update(`chatscan:channel:${id}`).digest('hex');
  return { id, userA, userB, channelHash };
}

/**
 * Encrypts plaintext into an AES-256-GCM envelope identical to CrypterChat/ChatScan SDK.
 * Plaintext is never persisted and never sent to the blockchain explorer.
 */
function sealPrivateEnvelope(plaintext: string): {
  envelopeHex: string;
  keyHex: string;
  ciphertextHash: string;
  size: number;
} {
  const key = randomBytes(32);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  const envelope = Buffer.concat([iv, authTag, ciphertext]);

  return {
    envelopeHex: envelope.toString('hex'),
    keyHex: key.toString('hex'),
    ciphertextHash: createHash('sha256').update(envelope).digest('hex'),
    size: envelope.length
  };
}

function openPrivateEnvelope(envelopeHex: string, keyHex: string): { plaintext: string; digestHex: string } {
  const envelope = Buffer.from(envelopeHex, 'hex');
  const digestHex = createHash('sha256').update(envelope).digest('hex');
  const iv = envelope.subarray(0, 12);
  const authTag = envelope.subarray(12, 28);
  const ciphertext = envelope.subarray(28);
  const decipher = createDecipheriv('aes-256-gcm', Buffer.from(keyHex, 'hex'), iv);
  decipher.setAuthTag(authTag);
  const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  return { plaintext: plain, digestHex };
}

interface ChainSubmitResponse {
  ref: string;
  hash: string;
  id: number;
  status: string;
  rejectionReason: string | null;
  commitment: string;
  explorerUrl: string;
  record?: {
    blockHeight?: number | null;
    contentAvailable?: boolean;
  };
}

/**
 * Submits ONLY the ciphertext digest and opaque channel metadata to TeleChain X11.
 * Message content never leaves Telebey's private encrypted delivery layer.
 */
async function commitDigestToTeleChain(args: {
  ciphertextHash: string;
  size: number;
  protocol: string;
  channelHash: string;
}): Promise<ChainSubmitResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${CHATSCAN_URL}/api/v1/records`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
        ...(CHATSCAN_INGEST_KEY ? { authorization: `Bearer ${CHATSCAN_INGEST_KEY}` } : {})
      },
      body: JSON.stringify({
        ciphertextHash: args.ciphertextHash,
        size: args.size,
        protocol: args.protocol,
        channelHash: args.channelHash,
        nonce: randomBytes(16).toString('hex'),
        appVersion: 'telebey-community-1.0'
      }),
      signal: controller.signal
    });
    const payload = (await res.json().catch(() => ({}))) as ChainSubmitResponse & { error?: { message?: string } };
    if (!res.ok || !payload?.ref) {
      throw new Error(payload?.error?.message || `TeleChain node returned HTTP ${res.status}`);
    }
    return {
      ...payload,
      explorerUrl: `/explorer/tx/${payload.ref}`
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface PrivateConversationSummary {
  id: string;
  peerId: string;
  peerName: string;
  channelHash: string;
  channelExplorerUrl: string;
  lastMessageAt: string;
  messageCount: number;
  lastRef: string | null;
  lastChainStatus: string | null;
}

export interface PrivateMessageView {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  recipientId: string;
  recipientName: string;
  mine: boolean;
  plaintext: string;
  integrityVerified: boolean;
  ciphertextHash: string;
  size: number;
  protocol: string;
  channelHash: string;
  chainRef: string;
  chainHash: string;
  chainRecordId: number;
  chainStatus: string;
  blockHeight: number | null;
  commitment: string;
  explorerUrl: string;
  contentAvailableOnChain: false;
  createdAt: string;
}

export interface PrivateDirectoryPeer {
  id: string;
  name: string;
  source: string;
}

export async function listPrivateDirectory(currentUserId: string): Promise<PrivateDirectoryPeer[]> {
  const db = await openDb();
  await ensureDmTables(db);

  const peers = new Map<string, PrivateDirectoryPeer>();
  const add = (id: string, name: string, source: string) => {
    const uid = String(id || '').trim();
    if (!uid || uid === currentUserId) return;
    if (!peers.has(uid)) {
      peers.set(uid, { id: uid, name: publicFirstName(name || uid), source });
    }
  };

  const [postsRes, repliesRes, groupRes, profRes] = await Promise.all([
    db.execute('SELECT DISTINCT user_id, author_name FROM telebey_community_posts LIMIT 200').catch(() => ({ rows: [] as Row[] })),
    db.execute('SELECT DISTINCT user_id, author_name FROM telebey_community_replies LIMIT 200').catch(() => ({ rows: [] as Row[] })),
    db.execute('SELECT DISTINCT user_id, member_name FROM telebey_community_group_members LIMIT 200').catch(() => ({ rows: [] as Row[] })),
    db.execute('SELECT user_id, display_name FROM telebey_user_profiles LIMIT 200').catch(() => ({ rows: [] as Row[] }))
  ]);

  for (const r of postsRes.rows) add(String(r.user_id ?? ''), String(r.author_name ?? ''), 'community');
  for (const r of repliesRes.rows) add(String(r.user_id ?? ''), String(r.author_name ?? ''), 'community');
  for (const r of groupRes.rows) add(String(r.user_id ?? ''), String(r.member_name ?? ''), 'group');
  for (const r of profRes.rows) add(String(r.user_id ?? ''), String(r.display_name ?? ''), 'member');

  return [...peers.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export async function resolvePeer(recipientId: string, fallbackName = ''): Promise<{ id: string; name: string }> {
  const cleanId = recipientId.trim();
  const db = await openDb();
  await ensureDmTables(db);

  // Check profiles or community activity for a display name
  const [prof, post, grp] = await Promise.all([
    db.execute({ sql: 'SELECT user_id, display_name FROM telebey_user_profiles WHERE user_id = ? LIMIT 1', args: [cleanId] }).catch(() => ({ rows: [] as Row[] })),
    db.execute({ sql: 'SELECT user_id, author_name FROM telebey_community_posts WHERE user_id = ? LIMIT 1', args: [cleanId] }).catch(() => ({ rows: [] as Row[] })),
    db.execute({ sql: 'SELECT user_id, member_name FROM telebey_community_group_members WHERE user_id = ? LIMIT 1', args: [cleanId] }).catch(() => ({ rows: [] as Row[] }))
  ]);

  const foundName =
    String(prof.rows[0]?.display_name ?? '').trim() ||
    String(post.rows[0]?.author_name ?? '').trim() ||
    String(grp.rows[0]?.member_name ?? '').trim() ||
    fallbackName.trim() ||
    cleanId;

  return { id: cleanId, name: publicFirstName(foundName) };
}

export async function listPrivateConversations(currentUserId: string): Promise<PrivateConversationSummary[]> {
  const db = await openDb();
  await ensureDmTables(db);

  const convRes = await db.execute({
    sql: `SELECT c.*,
            (SELECT COUNT(*) FROM telebey_community_dm_messages m WHERE m.conversation_id = c.id) AS msg_count,
            (SELECT m.chain_ref FROM telebey_community_dm_messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_ref,
            (SELECT m.chain_status FROM telebey_community_dm_messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_status
          FROM telebey_community_dm_conversations c
          WHERE c.user_a = ? OR c.user_b = ?
          ORDER BY c.last_message_at DESC
          LIMIT 60`,
    args: [currentUserId, currentUserId]
  });

  return convRes.rows.map((row) => {
    const isA = String(row.user_a) === currentUserId;
    const peerId = isA ? String(row.user_b) : String(row.user_a);
    const peerName = publicFirstName(isA ? String(row.user_b_name || peerId) : String(row.user_a_name || peerId));
    const ch = String(row.channel_hash);
    return {
      id: String(row.id),
      peerId,
      peerName,
      channelHash: ch,
      channelExplorerUrl: `/explorer/search?q=${encodeURIComponent(ch)}`,
      lastMessageAt: String(row.last_message_at),
      messageCount: Number(row.msg_count ?? 0),
      lastRef: row.last_ref ? String(row.last_ref) : null,
      lastChainStatus: row.last_status ? String(row.last_status) : null
    };
  });
}

export async function listPrivateMessages(
  currentUserId: string,
  conversationId: string
): Promise<{ conversation: PrivateConversationSummary; messages: PrivateMessageView[] } | null> {
  const db = await openDb();
  await ensureDmTables(db);

  const convRes = await db.execute({
    sql: 'SELECT * FROM telebey_community_dm_conversations WHERE id = ? LIMIT 1',
    args: [conversationId]
  });
  const convRow = convRes.rows[0];
  if (!convRow) return null;

  const userA = String(convRow.user_a);
  const userB = String(convRow.user_b);
  if (currentUserId !== userA && currentUserId !== userB) {
    return null;
  }

  const msgRes = await db.execute({
    sql: 'SELECT * FROM telebey_community_dm_messages WHERE conversation_id = ? ORDER BY created_at ASC LIMIT 200',
    args: [conversationId]
  });

  const messages: PrivateMessageView[] = [];
  for (const row of msgRes.rows) {
    let chainStatus = String(row.chain_status || 'pending');
    let blockHeight: number | null = row.block_height === null || row.block_height === undefined ? null : Number(row.block_height);
    const chainRef = String(row.chain_ref);

    // Refresh pending chain records against the live TeleChain node so bubbles update to Confirmed · Block #N
    if (chainStatus === 'pending' && chainRef.includes('/')) {
      const [h, idPart] = chainRef.split('/');
      if (h && idPart) {
        const live = await getExplorerRecord(h, idPart).catch(() => null);
        if (live && (live.status !== chainStatus || live.blockHeight !== blockHeight)) {
          chainStatus = live.status;
          blockHeight = live.blockHeight;
          await db
            .execute({
              sql: 'UPDATE telebey_community_dm_messages SET chain_status = ?, block_height = ? WHERE id = ?',
              args: [chainStatus, blockHeight, String(row.id)]
            })
            .catch(() => {});
        }
      }
    }

    let plaintext = '';
    let integrityVerified = false;
    try {
      const keyHex = unseal(DM_KEY_PURPOSE, String(row.key_sealed), conversationId);
      const opened = openPrivateEnvelope(String(row.envelope_hex), keyHex);
      plaintext = opened.plaintext;
      integrityVerified = opened.digestHex === String(row.ciphertext_hash);
    } catch {
      plaintext = '[Unable to decrypt message envelope]';
      integrityVerified = false;
    }

    messages.push({
      id: String(row.id),
      conversationId,
      senderId: String(row.sender_id),
      senderName: publicFirstName(String(row.sender_name || row.sender_id)),
      recipientId: String(row.recipient_id),
      recipientName: publicFirstName(String(row.recipient_name || row.recipient_id)),
      mine: String(row.sender_id) === currentUserId,
      plaintext,
      integrityVerified,
      ciphertextHash: String(row.ciphertext_hash),
      size: Number(row.ciphertext_size ?? 0),
      protocol: String(row.protocol || 'C7'),
      channelHash: String(row.channel_hash),
      chainRef,
      chainHash: String(row.chain_hash),
      chainRecordId: Number(row.chain_record_id ?? 0),
      chainStatus,
      blockHeight,
      commitment: String(row.commitment || ''),
      explorerUrl: String(row.explorer_url || `/explorer/tx/${chainRef}`),
      contentAvailableOnChain: false,
      createdAt: String(row.created_at)
    });
  }

  const isA = userA === currentUserId;
  const peerId = isA ? userB : userA;
  const peerName = publicFirstName(isA ? String(convRow.user_b_name || peerId) : String(convRow.user_a_name || peerId));
  const ch = String(convRow.channel_hash);
  const last = messages[messages.length - 1];

  return {
    conversation: {
      id: conversationId,
      peerId,
      peerName,
      channelHash: ch,
      channelExplorerUrl: `/explorer/search?q=${encodeURIComponent(ch)}`,
      lastMessageAt: String(convRow.last_message_at),
      messageCount: messages.length,
      lastRef: last?.chainRef ?? null,
      lastChainStatus: last?.chainStatus ?? null
    },
    messages
  };
}

export async function sendPrivateMessage(args: {
  senderId: string;
  senderName: string;
  recipientId: string;
  recipientName?: string;
  content: string;
}): Promise<{
  conversation: PrivateConversationSummary;
  message: PrivateMessageView;
}> {
  const cleanText = args.content.trim();
  if (!cleanText) throw new Error('Write a message before sending.');
  if (cleanText.length > 4000) throw new Error('Message is too long (maximum 4,000 characters).');

  const senderId = args.senderId.trim();
  const recipientId = args.recipientId.trim();
  if (!recipientId) throw new Error('Choose a member to message.');
  if (recipientId === senderId) throw new Error('You cannot send a private message to yourself.');

  const db = await openDb();
  await ensureDmTables(db);

  const senderLabel = publicFirstName(args.senderName || senderId);
  const peer = await resolvePeer(recipientId, args.recipientName);
  const conv = deterministicConversationId(senderId, peer.id);
  const now = new Date().toISOString();

  // 1. Encrypt message locally into an AES-256-GCM ciphertext envelope (never store plaintext)
  const sealed = sealPrivateEnvelope(cleanText);
  const keySealed = seal(DM_KEY_PURPOSE, sealed.keyHex, conv.id);

  // 2. Commit ONLY the SHA-256 ciphertext digest + opaque channel hash to TeleChain X11
  const onChain = await commitDigestToTeleChain({
    ciphertextHash: sealed.ciphertextHash,
    size: sealed.size,
    protocol: 'C7',
    channelHash: conv.channelHash
  });

  // 3. Upsert private conversation & store encrypted envelope for the two participants only
  const userAName = conv.userA === senderId ? senderLabel : peer.name;
  const userBName = conv.userB === senderId ? senderLabel : peer.name;
  const msgId = `dmmsg_${randomUUID().replace(/-/g, '').slice(0, 20)}`;

  await db.batch(
    [
      {
        sql: `INSERT INTO telebey_community_dm_conversations
                (id, user_a, user_b, user_a_name, user_b_name, channel_hash, last_message_at, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                user_a_name = excluded.user_a_name,
                user_b_name = excluded.user_b_name,
                last_message_at = excluded.last_message_at`,
        args: [conv.id, conv.userA, conv.userB, userAName, userBName, conv.channelHash, now, now]
      },
      {
        sql: `INSERT INTO telebey_community_dm_messages (
                id, conversation_id, sender_id, sender_name, recipient_id, recipient_name,
                envelope_hex, key_sealed, ciphertext_hash, ciphertext_size, protocol, channel_hash,
                chain_ref, chain_hash, chain_record_id, chain_status, block_height, commitment, explorer_url, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          msgId,
          conv.id,
          senderId,
          senderLabel,
          peer.id,
          peer.name,
          sealed.envelopeHex,
          keySealed,
          sealed.ciphertextHash,
          sealed.size,
          'C7',
          conv.channelHash,
          onChain.ref,
          onChain.hash,
          onChain.id,
          onChain.status,
          onChain.record?.blockHeight ?? null,
          onChain.commitment || '',
          onChain.explorerUrl,
          now
        ]
      }
    ],
    'write'
  );

  return {
    conversation: {
      id: conv.id,
      peerId: peer.id,
      peerName: peer.name,
      channelHash: conv.channelHash,
      channelExplorerUrl: `/explorer/search?q=${encodeURIComponent(conv.channelHash)}`,
      lastMessageAt: now,
      messageCount: 1,
      lastRef: onChain.ref,
      lastChainStatus: onChain.status
    },
    message: {
      id: msgId,
      conversationId: conv.id,
      senderId,
      senderName: senderLabel,
      recipientId: peer.id,
      recipientName: peer.name,
      mine: true,
      plaintext: cleanText,
      integrityVerified: true,
      ciphertextHash: sealed.ciphertextHash,
      size: sealed.size,
      protocol: 'C7',
      channelHash: conv.channelHash,
      chainRef: onChain.ref,
      chainHash: onChain.hash,
      chainRecordId: onChain.id,
      chainStatus: onChain.status,
      blockHeight: onChain.record?.blockHeight ?? null,
      commitment: onChain.commitment || '',
      explorerUrl: onChain.explorerUrl,
      contentAvailableOnChain: false,
      createdAt: now
    }
  };
}

export async function getTeleChainLiveSummary(): Promise<Pick<ExplorerStatus, 'status' | 'network' | 'height' | 'blocks'> | null> {
  try {
    const s = await getExplorerStatus();
    return { status: s.status, network: s.network, height: s.height, blocks: s.blocks };
  } catch {
    return null;
  }
}
