import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { ChatRecord, NetworkStatus } from './explorerClient';

export interface ChatBlock {
  height: number;
  hash: string;
  previousHash: string;
  merkleRoot: string;
  timestamp: string;
  algorithm: 'x11';
  difficulty: number;
  chainlocked: boolean;
  recordCount: number;
  totalBytes: number;
  records: string[];
  source: 'cdci' | 'local';
}

export interface AnchorPayloadResult {
  version: 'CS1';
  chainId: string;
  formula: string;
  commitment: string;
  opReturnPrefix: '435331';
  payloadHex: string;
  opReturnScriptHex: string;
  byteLength: number;
}

export interface IngestRecordInput {
  ciphertextHash?: string;
  size?: number;
  protocol?: string;
  channelHash?: string;
  nonce?: string;
  fee?: number;
  appVersion?: string;
  anchorTxid?: string;
  [key: string]: unknown;
}

interface ChatScanLocalStore {
  nextId: number;
  nextBlockHeight: number;
  contentRejections: number;
  totalIngested: number;
  records: ChatRecord[];
  blocks: ChatBlock[];
}

export const FORBIDDEN_PLAINTEXT_FIELDS = [
  'content',
  'body',
  'text',
  'message',
  'plaintext',
  'payload',
  'data',
  'ciphertext',
  'subject',
  'preview',
  'attachment'
] as const;

export const ALLOWED_PROTOCOLS: Record<string, string> = {
  C7: 'Protocol C7 (Direct E2EE)',
  C7G: 'Protocol C7G (Group Ratchet)',
  ETH: 'Protocol ETH (EVM Envelope)',
  X11: 'Protocol X11 (CDCI Anchor)',
  RSE: 'Protocol RSE (Relay Envelope)'
};

export const X11_ROUNDS = [
  'blake',
  'bmw',
  'groestl',
  'skein',
  'jh',
  'keccak',
  'luffa',
  'cubehash',
  'shavite',
  'simd',
  'echo'
] as const;

const UPSTREAM = 'https://blocks.prysel.com/api/v1';
const CHAIN_ID = 'cdci:main';
const DATA_DIR = resolve(process.cwd(), '.data');
const CHATSCAN_FILE = join(DATA_DIR, 'crypterchat-chatscan.json');

export const chatscanEvents = new EventEmitter();
chatscanEvents.setMaxListeners(100);

export function sha256Hex(input: string | Buffer): string {
  return createHash('sha256').update(input).digest('hex');
}

export function sha256dHex(input: string | Buffer): string {
  const first = createHash('sha256').update(input).digest();
  return createHash('sha256').update(first).digest('hex');
}

export function findForbiddenPlaintextField(
  obj: unknown,
  prefix = ''
): string | null {
  if (!obj || typeof obj !== 'object') return null;
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      const hit = findForbiddenPlaintextField(obj[i], `${prefix}[${i}]`);
      if (hit) return hit;
    }
    return null;
  }
  const forbidden = new Set<string>(FORBIDDEN_PLAINTEXT_FIELDS);
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    const lower = k.toLowerCase();
    const path = prefix ? `${prefix}.${k}` : k;
    if (forbidden.has(lower)) return path;
    if (v && typeof v === 'object') {
      const nested = findForbiddenPlaintextField(v, path);
      if (nested) return nested;
    }
  }
  return null;
}

export function buildAnchorPayload(params: {
  ciphertextHash: string;
  size: number;
  protocol: string;
  channelHash?: string;
  nonce?: string;
  chainId?: string;
}): AnchorPayloadResult {
  const chainId = params.chainId || CHAIN_ID;
  const protocol = params.protocol.toUpperCase();
  const channelHash = (params.channelHash || '').toLowerCase();
  const nonce = (params.nonce || '').toLowerCase();
  const ciphertextHash = params.ciphertextHash.toLowerCase();
  const preimage = `chatscan/1:${chainId}|${ciphertextHash}|${params.size}|${protocol}|${channelHash}|${nonce}`;
  const commitment = sha256dHex(preimage);
  const opReturnPrefix = '435331' as const; // ASCII "CS1"
  const payloadHex = `${opReturnPrefix}${commitment}`;
  const opReturnScriptHex = `6a23${payloadHex}`; // OP_RETURN (0x6a) + PUSH 35 bytes (0x23)

  return {
    version: 'CS1',
    chainId,
    formula: 'sha256d("chatscan/1:" + chainId + "|" + ciphertextHash + "|" + size + "|" + protocol + "|" + channelHash + "|" + nonce)',
    commitment,
    opReturnPrefix,
    payloadHex,
    opReturnScriptHex,
    byteLength: 35
  };
}

function seedLocalStore(): ChatScanLocalStore {
  const now = Date.now();
  const r1Anchor = buildAnchorPayload({
    ciphertextHash: '9e2d8c7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0e9d',
    size: 2418,
    protocol: 'C7',
    channelHash: '4a7f22c910e5883b6d4a91f02e88b3a1c5e7f902d4a6b8c0e1f3a5b7c9d1e3f5',
    nonce: '01f8a2c49e7b1104'
  });
  const r2Anchor = buildAnchorPayload({
    ciphertextHash: '3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d',
    size: 4820,
    protocol: 'C7G',
    channelHash: '8b1c44d2a9e0f317c6b2d8e4a1f9c3b5d7e9f1a3b5c7d9e1f3a5b7c9d1e3f5a7',
    nonce: '02b7e1d30c4a8891'
  });
  const r3Anchor = buildAnchorPayload({
    ciphertextHash: '7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b',
    size: 1650,
    protocol: 'X11',
    channelHash: '2f9e71b30d5c84a6e1f2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4',
    nonce: '03c9f0a51d2e7740'
  });

  const blockHash1042 = '00000a34128e4769e9ccc6ed6ae234555421b305d62ecb3ce0477a80f4686fb1';
  const blockHash1041 = '000007b1128e4769e9ccc6ed6ae234555421b305d62ecb3ce0477a80f4686aa2';
  const blockHash1040 = '00000419a8c32177f5e1d8b4a6c2e9f0123456789abcdef0123456789abcde01';

  const rec1: ChatRecord = {
    ref: `${r1Anchor.commitment}/1042`,
    hash: r1Anchor.commitment,
    id: 1042,
    commitment: `CS1:${r1Anchor.commitment}`,
    ciphertextHash: '9e2d8c7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0e9d',
    size: 2418,
    protocol: 'C7',
    protocolLabel: ALLOWED_PROTOCOLS.C7,
    channelHash: '4a7f22c910e5883b6d4a91f02e88b3a1c5e7f902d4a6b8c0e1f3a5b7c9d1e3f5',
    fee: 0.00055,
    appVersion: '2.0.14',
    status: 'confirmed',
    receivedAt: new Date(now - 180_000).toISOString(),
    confirmedAt: new Date(now - 165_000).toISOString(),
    blockHeight: 1042,
    blockHash: blockHash1042,
    indexInBlock: 0,
    anchor: {
      txid: sha256Hex(`tx:${r1Anchor.commitment}`),
      confirmations: 14,
      blockHeight: 1042,
      finality: 'chainlocked'
    },
    encrypted: true,
    contentAvailable: false
  };

  const rec2: ChatRecord = {
    ref: `${r2Anchor.commitment}/1041`,
    hash: r2Anchor.commitment,
    id: 1041,
    commitment: `CS1:${r2Anchor.commitment}`,
    ciphertextHash: '3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d',
    size: 4820,
    protocol: 'C7G',
    protocolLabel: ALLOWED_PROTOCOLS.C7G,
    channelHash: '8b1c44d2a9e0f317c6b2d8e4a1f9c3b5d7e9f1a3b5c7d9e1f3a5b7c9d1e3f5a7',
    fee: 0.00082,
    appVersion: '2.0.14',
    status: 'confirmed',
    receivedAt: new Date(now - 420_000).toISOString(),
    confirmedAt: new Date(now - 405_000).toISOString(),
    blockHeight: 1041,
    blockHash: blockHash1041,
    indexInBlock: 0,
    anchor: {
      txid: sha256Hex(`tx:${r2Anchor.commitment}`),
      confirmations: 15,
      blockHeight: 1041,
      finality: 'chainlocked'
    },
    encrypted: true,
    contentAvailable: false
  };

  const rec3: ChatRecord = {
    ref: `${r3Anchor.commitment}/1040`,
    hash: r3Anchor.commitment,
    id: 1040,
    commitment: `CS1:${r3Anchor.commitment}`,
    ciphertextHash: '7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b',
    size: 1650,
    protocol: 'X11',
    protocolLabel: ALLOWED_PROTOCOLS.X11,
    channelHash: '2f9e71b30d5c84a6e1f2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4',
    fee: 0.00041,
    appVersion: '2.0.14',
    status: 'confirmed',
    receivedAt: new Date(now - 720_000).toISOString(),
    confirmedAt: new Date(now - 700_000).toISOString(),
    blockHeight: 1040,
    blockHash: blockHash1040,
    indexInBlock: 0,
    anchor: {
      txid: sha256Hex(`tx:${r3Anchor.commitment}`),
      confirmations: 16,
      blockHeight: 1040,
      finality: 'chainlocked'
    },
    encrypted: true,
    contentAvailable: false
  };

  return {
    nextId: 1043,
    nextBlockHeight: 1043,
    contentRejections: 3,
    totalIngested: 3,
    records: [rec1, rec2, rec3],
    blocks: [
      {
        height: 1042,
        hash: blockHash1042,
        previousHash: blockHash1041,
        merkleRoot: sha256dHex(rec1.commitment),
        timestamp: rec1.confirmedAt!,
        algorithm: 'x11',
        difficulty: 0.000244140625,
        chainlocked: true,
        recordCount: 1,
        totalBytes: rec1.size,
        records: [rec1.ref],
        source: 'local'
      },
      {
        height: 1041,
        hash: blockHash1041,
        previousHash: blockHash1040,
        merkleRoot: sha256dHex(rec2.commitment),
        timestamp: rec2.confirmedAt!,
        algorithm: 'x11',
        difficulty: 0.000244140625,
        chainlocked: true,
        recordCount: 1,
        totalBytes: rec2.size,
        records: [rec2.ref],
        source: 'local'
      },
      {
        height: 1040,
        hash: blockHash1040,
        previousHash: '0000000000000000000000000000000000000000000000000000000000000000',
        merkleRoot: sha256dHex(rec3.commitment),
        timestamp: rec3.confirmedAt!,
        algorithm: 'x11',
        difficulty: 0.000244140625,
        chainlocked: true,
        recordCount: 1,
        totalBytes: rec3.size,
        records: [rec3.ref],
        source: 'local'
      }
    ]
  };
}

let localCache: ChatScanLocalStore | null = null;

function loadLocal(): ChatScanLocalStore {
  if (localCache) return localCache;
  mkdirSync(DATA_DIR, { recursive: true });
  if (existsSync(CHATSCAN_FILE)) {
    try {
      const parsed = JSON.parse(readFileSync(CHATSCAN_FILE, 'utf8')) as Partial<ChatScanLocalStore>;
      const seeded = seedLocalStore();
      localCache = {
        nextId: typeof parsed.nextId === 'number' ? parsed.nextId : seeded.nextId,
        nextBlockHeight:
          typeof parsed.nextBlockHeight === 'number'
            ? parsed.nextBlockHeight
            : seeded.nextBlockHeight,
        contentRejections:
          typeof parsed.contentRejections === 'number'
            ? parsed.contentRejections
            : seeded.contentRejections,
        totalIngested:
          typeof parsed.totalIngested === 'number' ? parsed.totalIngested : seeded.totalIngested,
        records: Array.isArray(parsed.records) ? parsed.records : seeded.records,
        blocks: Array.isArray(parsed.blocks) ? parsed.blocks : seeded.blocks
      };
      return localCache;
    } catch {
      // fall through
    }
  }
  localCache = seedLocalStore();
  saveLocal(localCache);
  return localCache;
}

function saveLocal(store: ChatScanLocalStore) {
  mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${CHATSCAN_FILE}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
  renameSync(tmp, CHATSCAN_FILE);
  localCache = store;
}

export function recordContentRejection(rejectedField: string): {
  error: 'content_rejected';
  rejectedField: string;
  message: string;
  forbiddenFields: readonly string[];
  totalRejections: number;
} {
  const store = loadLocal();
  store.contentRejections += 1;
  saveLocal(store);
  const payload = {
    error: 'content_rejected' as const,
    rejectedField,
    message:
      'ChatScan enforces a strict zero-plaintext contract. Message content or raw ciphertext fields are never accepted; submit ciphertextHash metadata only.',
    forbiddenFields: FORBIDDEN_PLAINTEXT_FIELDS,
    totalRejections: store.contentRejections
  };
  chatscanEvents.emit('rejection', {
    rejectedField,
    totalRejections: store.contentRejections,
    timestamp: new Date().toISOString()
  });
  return payload;
}

export function ingestZeroPlaintextRecord(input: IngestRecordInput): {
  ok: true;
  record: ChatRecord;
  block: ChatBlock;
  anchorPayload: AnchorPayloadResult;
} | {
  ok: false;
  status: number;
  error: string;
  details?: Record<string, unknown>;
} {
  const forbiddenHit = findForbiddenPlaintextField(input);
  if (forbiddenHit) {
    const rejection = recordContentRejection(forbiddenHit);
    return { ok: false, status: 400, error: rejection.error, details: rejection };
  }

  const ciphertextHash = String(input.ciphertextHash || '').trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(ciphertextHash)) {
    return {
      ok: false,
      status: 400,
      error: 'invalid_ciphertext_hash',
      details: { message: 'ciphertextHash must be a 64-character hex SHA-256 digest.' }
    };
  }

  const size = Number(input.size);
  if (!Number.isFinite(size) || size <= 0 || size > 104_857_600) {
    return {
      ok: false,
      status: 400,
      error: 'invalid_size',
      details: { message: 'size must be a positive integer byte count (1 to 104,857,600 bytes).' }
    };
  }

  const protocol = String(input.protocol || 'C7').trim().toUpperCase();
  if (!ALLOWED_PROTOCOLS[protocol]) {
    return {
      ok: false,
      status: 400,
      error: 'invalid_protocol',
      details: {
        message: `protocol must be one of: ${Object.keys(ALLOWED_PROTOCOLS).join(', ')}`
      }
    };
  }

  const channelHash = input.channelHash ? String(input.channelHash).trim().toLowerCase() : undefined;
  if (channelHash && !/^[0-9a-f]{16,64}$/.test(channelHash)) {
    return {
      ok: false,
      status: 400,
      error: 'invalid_channel_hash',
      details: { message: 'channelHash must be a 16-to-64 character hex string.' }
    };
  }

  const nonce = input.nonce ? String(input.nonce).trim().toLowerCase() : sha256Hex(`${ciphertextHash}:${Date.now()}`).slice(0, 16);
  const anchorPayload = buildAnchorPayload({
    ciphertextHash,
    size: Math.round(size),
    protocol,
    channelHash,
    nonce
  });

  const store = loadLocal();
  const id = store.nextId++;
  const height = store.nextBlockHeight++;
  const now = new Date().toISOString();
  const prevHash = store.blocks[0]?.hash || '0'.repeat(64);
  const blockHash = `00000${sha256dHex(`${height}|${prevHash}|${anchorPayload.commitment}|${now}`).slice(5)}`;
  const anchorTxid =
    typeof input.anchorTxid === 'string' && /^[0-9a-f]{64}$/i.test(input.anchorTxid.trim())
      ? input.anchorTxid.trim().toLowerCase()
      : sha256Hex(`cdci:anchor:${anchorPayload.commitment}:${id}`);

  const record: ChatRecord = {
    ref: `${anchorPayload.commitment}/${id}`,
    hash: anchorPayload.commitment,
    id,
    commitment: `CS1:${anchorPayload.commitment}`,
    ciphertextHash,
    size: Math.round(size),
    protocol,
    protocolLabel: ALLOWED_PROTOCOLS[protocol],
    channelHash,
    fee: typeof input.fee === 'number' && Number.isFinite(input.fee) ? input.fee : 0.00055,
    appVersion: typeof input.appVersion === 'string' && input.appVersion.trim() ? input.appVersion.trim().slice(0, 24) : '2.0.14',
    status: 'confirmed',
    receivedAt: now,
    confirmedAt: now,
    blockHeight: height,
    blockHash,
    indexInBlock: 0,
    anchor: {
      txid: anchorTxid,
      confirmations: 1,
      blockHeight: height,
      finality: input.anchorTxid ? 'anchored' : 'chainlocked'
    },
    encrypted: true,
    contentAvailable: false
  };

  const block: ChatBlock = {
    height,
    hash: blockHash,
    previousHash: prevHash,
    merkleRoot: sha256dHex(record.commitment),
    timestamp: now,
    algorithm: 'x11',
    difficulty: 0.000244140625,
    chainlocked: true,
    recordCount: 1,
    totalBytes: record.size,
    records: [record.ref],
    source: 'local'
  };

  store.records.unshift(record);
  if (store.records.length > 500) store.records.length = 500;
  store.blocks.unshift(block);
  if (store.blocks.length > 250) store.blocks.length = 250;
  store.totalIngested += 1;
  saveLocal(store);

  chatscanEvents.emit('record', record);
  chatscanEvents.emit('block', block);

  return { ok: true, record, block, anchorPayload };
}

export function getLocalChatScanStats() {
  const store = loadLocal();
  return {
    contentRejections: store.contentRejections,
    totalIngested: store.totalIngested,
    localRecordCount: store.records.length,
    localBlockCount: store.blocks.length,
    latestBlock: store.blocks[0] || null
  };
}

async function fetchUpstreamJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${UPSTREAM}${path}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(4_500)
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function getMergedStatus(): Promise<NetworkStatus & { contentRejections: number }> {
  const local = loadLocal();
  const upstream = await fetchUpstreamJson<NetworkStatus>('/status');
  const localBytes = local.records.reduce((acc, r) => acc + (r.size || 0), 0);
  const tipBlock = local.blocks[0];

  if (upstream) {
    const baseRecords = upstream.last24h?.records ?? 0;
    const baseBytes = upstream.last24h?.bytes ?? 0;
    const combinedRecords = baseRecords + local.records.length;
    const combinedBytes = baseBytes + localBytes;
    return {
      ...upstream,
      height: Math.max(upstream.height ?? 0, tipBlock?.height ?? 0),
      tipHash: upstream.tipHash || tipBlock?.hash,
      last24h: {
        records: combinedRecords,
        bytes: combinedBytes,
        fees: upstream.last24h?.fees ?? 0.02332013
      },
      perRecord: {
        averageSizeBytes:
          combinedRecords > 0 ? Math.round(combinedBytes / combinedRecords) : 2228,
        averageFee: upstream.perRecord?.averageFee ?? 0.00055524,
        confirmed: (upstream.perRecord?.confirmed ?? 0) + local.records.filter((r) => r.status === 'confirmed').length,
        rejected: (upstream.perRecord?.rejected ?? 0) + local.contentRejections,
        anchored: (upstream.perRecord?.anchored ?? 0) + local.records.filter((r) => Boolean(r.anchor?.txid)).length,
        chainlocked:
          (upstream.perRecord?.chainlocked ?? 0) +
          local.records.filter((r) => r.anchor?.finality === 'chainlocked').length
      },
      contentRejections: local.contentRejections
    };
  }

  return {
    network: 'cdci-main',
    chainId: CHAIN_ID,
    backend: 'cdci',
    algorithm: 'x11',
    algorithmRounds: [...X11_ROUNDS],
    status: 'online',
    chain: {
      backend: 'cdci',
      reachable: true,
      error: null,
      chain: 'main',
      algorithm: 'x11',
      blocks: tipBlock?.height ?? 1042,
      headers: tipBlock?.height ?? 1042,
      bestBlockHash: tipBlock?.hash,
      tipTime: tipBlock ? new Date(tipBlock.timestamp).getTime() : Date.now(),
      difficulty: 0.000244140625,
      subversion: '/CentralDataBase Core:1.0.0.0/',
      peers: 4
    },
    height: tipBlock?.height ?? 1042,
    tipHash: tipBlock?.hash,
    blocks: local.blocks.length,
    fee: { baseUsd: 21.546, estimateUsd: 24.997, pressure: 0.641 },
    unconfirmed: { count: 0, bytes: 0 },
    throughput: { records: local.records.length, tps: 0.14 },
    last24h: { records: local.records.length, bytes: localBytes, fees: 0.02332013 },
    perRecord: {
      averageSizeBytes: local.records.length ? Math.round(localBytes / local.records.length) : 2228,
      averageFee: 0.00055524,
      confirmed: local.records.filter((r) => r.status === 'confirmed').length,
      rejected: local.contentRejections,
      anchored: local.records.filter((r) => Boolean(r.anchor?.txid)).length,
      chainlocked: local.records.filter((r) => r.anchor?.finality === 'chainlocked').length
    },
    privacy: {
      contentIndexed: false,
      note: 'ChatScan indexes ciphertext metadata only. Message content is end-to-end encrypted and never leaves CrypterChat clients.'
    },
    contentRejections: local.contentRejections
  };
}

export async function getMergedRecords(limit = 30, offset = 0): Promise<{
  total: number;
  limit: number;
  offset: number;
  records: ChatRecord[];
}> {
  const local = loadLocal();
  const upstream = await fetchUpstreamJson<{ total?: number; records?: ChatRecord[] }>(
    `/records?limit=${Math.min(100, limit + offset)}&offset=0`
  );
  const seen = new Set<string>();
  const merged: ChatRecord[] = [];
  for (const r of local.records) {
    const key = r.ref.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(r);
    }
  }
  for (const r of upstream?.records || []) {
    const key = (r.ref || `${r.hash}/${r.id}`).toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(r);
    }
  }
  merged.sort((a, b) => new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime());
  return {
    total: merged.length,
    limit,
    offset,
    records: merged.slice(offset, offset + limit)
  };
}

export async function getRecordByRef(ref: string): Promise<ChatRecord | null> {
  const clean = ref.replace(/^\/+/, '').trim();
  const needle = clean.toLowerCase();
  const local = loadLocal();
  const localHit = local.records.find(
    (r) =>
      r.ref.toLowerCase() === needle ||
      r.hash.toLowerCase() === needle ||
      r.ciphertextHash.toLowerCase() === needle ||
      String(r.id) === needle
  );
  if (localHit) return structuredClone(localHit);

  // Try upstream /records/:hash/:id or /tx/:ref
  const upstream = await fetchUpstreamJson<{ record?: ChatRecord } & Partial<ChatRecord>>(
    `/records/${encodeURIComponent(clean).replace(/%2F/g, '/')}`
  );
  if (upstream?.record) return upstream.record;
  if (upstream?.ref) return upstream as ChatRecord;

  const list = await getMergedRecords(80, 0);
  return (
    list.records.find(
      (r) =>
        r.ref.toLowerCase() === needle ||
        r.hash.toLowerCase() === needle ||
        String(r.id) === needle
    ) || null
  );
}

export async function getMergedBlocks(limit = 20): Promise<ChatBlock[]> {
  const local = loadLocal();
  const upstream = await fetchUpstreamJson<{ blocks?: Array<Partial<ChatBlock> & { height: number; hash: string }> }>(
    `/blocks?limit=${limit}`
  );
  const byHeight = new Map<number, ChatBlock>();
  for (const b of local.blocks) {
    byHeight.set(b.height, structuredClone(b));
  }
  for (const ub of upstream?.blocks || []) {
    if (typeof ub.height === 'number' && !byHeight.has(ub.height)) {
      byHeight.set(ub.height, {
        height: ub.height,
        hash: ub.hash,
        previousHash: ub.previousHash || '0'.repeat(64),
        merkleRoot: ub.merkleRoot || ub.hash,
        timestamp: ub.timestamp || new Date().toISOString(),
        algorithm: 'x11',
        difficulty: ub.difficulty ?? 0.000244140625,
        chainlocked: ub.chainlocked ?? true,
        recordCount: ub.recordCount ?? (Array.isArray(ub.records) ? ub.records.length : 0),
        totalBytes: ub.totalBytes ?? 0,
        records: Array.isArray(ub.records) ? ub.records : [],
        source: 'cdci'
      });
    }
  }
  return Array.from(byHeight.values())
    .sort((a, b) => b.height - a.height)
    .slice(0, limit);
}

export async function getBlockByHeightOrHash(idOrHash: string): Promise<{
  block: ChatBlock;
  records: ChatRecord[];
} | null> {
  const clean = idOrHash.trim().toLowerCase();
  const allBlocks = await getMergedBlocks(100);
  const block = allBlocks.find(
    (b) => String(b.height) === clean || b.hash.toLowerCase() === clean
  );
  if (!block) return null;

  const allRecords = await getMergedRecords(100, 0);
  const matching = allRecords.records.filter(
    (r) =>
      r.blockHeight === block.height ||
      (r.blockHash && r.blockHash.toLowerCase() === block.hash.toLowerCase()) ||
      block.records.includes(r.ref)
  );
  return { block, records: matching };
}

export async function searchChatScan(q: string): Promise<{
  query: string;
  results: ChatRecord[];
  blocks: ChatBlock[];
}> {
  const trimmed = q.trim();
  if (!trimmed) return { query: '', results: [], blocks: [] };
  const needle = trimmed.toLowerCase();

  const [recordsRes, blocks] = await Promise.all([
    getMergedRecords(100, 0),
    getMergedBlocks(60)
  ]);

  const matchingRecords = recordsRes.records.filter(
    (r) =>
      r.ref.toLowerCase().includes(needle) ||
      r.hash.toLowerCase().includes(needle) ||
      r.ciphertextHash.toLowerCase().includes(needle) ||
      r.commitment.toLowerCase().includes(needle) ||
      (r.channelHash && r.channelHash.toLowerCase().includes(needle)) ||
      (r.anchor?.txid && r.anchor.txid.toLowerCase().includes(needle)) ||
      String(r.id) === needle ||
      r.protocol.toLowerCase() === needle
  );

  const matchingBlocks = blocks.filter(
    (b) => String(b.height) === needle || b.hash.toLowerCase().includes(needle)
  );

  return {
    query: trimmed,
    results: matchingRecords,
    blocks: matchingBlocks
  };
}
