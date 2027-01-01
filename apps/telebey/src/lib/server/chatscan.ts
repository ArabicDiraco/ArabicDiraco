import { error } from '@sveltejs/kit';

export interface ExplorerAnchor {
  txid: string;
  outputIndex: number | null;
  confirmations: number;
  chainlock: boolean;
  finality: string;
  blockHeight: number | null;
  blockHash: string | null;
  verifiedAt: string | null;
}

export interface ExplorerRecord {
  ref: string;
  hash: string;
  id: number;
  status: 'confirmed' | 'pending' | 'rejected' | string;
  rejectionReason: string | null;
  ciphertextHash: string;
  size: number;
  protocol: string;
  protocolLabel: string;
  channelHash: string | null;
  fee: number;
  appVersion: string | null;
  receivedAt: string;
  confirmedAt: string | null;
  blockHeight: number | null;
  blockHash: string | null;
  indexInBlock: number | null;
  commitment: string;
  anchor: ExplorerAnchor | null;
}

export interface ExplorerBlock {
  source: 'local' | 'cdci' | string;
  height: number;
  hash: string;
  previousHash: string;
  nextHash: string | null;
  merkleRoot: string;
  timestamp: string;
  algorithm: string;
  difficulty: number | null;
  chainwork: string | null;
  nonce: number;
  bits: string | null;
  version: number | null;
  txCount: number;
  sizeBytes: number;
  confirmations: number | null;
  chainlock: boolean;
  totalFees: number | null;
  sealedBy: string | null;
  recordRefs: string[] | null;
}

export interface ExplorerProtocol {
  id: string;
  label: string;
  maxCiphertextBytes: number;
}

export interface ExplorerStatus {
  network: string;
  chainId: string;
  backend: 'local' | 'cdci' | string;
  algorithm: string;
  algorithmRounds: string[];
  status: 'online' | 'degraded' | 'syncing' | 'paused' | 'offline' | string;
  chain: {
    backend: string;
    reachable: boolean;
    error: string | null;
    chain: string;
    algorithm: string;
    blocks: number | null;
    headers: number | null;
    bestBlockHash: string | null;
    difficulty: number | null;
    peers: number | null;
    mempool: { size: number; bytes: number };
    chainlock: { height: number } | null;
    subversion: string | null;
    tipTime?: string | null;
  };
  anchoring: {
    mode: string;
    marker: string;
    payloadBytes: number;
    confirmationsForFinality: number;
    required: boolean;
  };
  sealer: {
    enabled: boolean;
    intervalMs: number;
    maxRecordsPerBlock: number;
    difficultyNibbles: number;
  };
  height: number | null;
  tipHash: string | null;
  tipAgeMs: number | null;
  blocks: number;
  fee: { baseUsd: number; estimateUsd: number; pressure: number };
  unconfirmed: { count: number; bytes: number };
  throughput: { records: number; tps: number };
  last24h: { records: number; bytes: number; fees: number; blocks: number };
  perRecord: {
    averageSizeBytes: number;
    averageFee: number;
    confirmed: number;
    rejected: number;
    anchored: number;
    chainlocked: number;
  };
  protocols: ExplorerProtocol[];
  privacy: { contentIndexed: boolean; note: string };
}

export interface ExplorerAlgorithm {
  algorithm: string;
  backend: string;
  rounds: { order: number; slot: string; digest: string }[];
  reference: string;
  note: string;
}

export interface ExplorerSearchResult {
  query: string;
  kind: string;
  results: Array<
    | { type: 'record'; url: string; record: ExplorerRecord }
    | { type: 'block'; url: string; block: ExplorerBlock }
  >;
}

const CHATSCAN_URL = (process.env.CHATSCAN_INTERNAL_URL || 'http://127.0.0.1:3010').replace(/\/+$/, '');

async function fetchExplorer<T>(path: string, { allowNotFound = false } = {}): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(`${CHATSCAN_URL}${path}`, {
      headers: { accept: 'application/json' },
      signal: controller.signal
    });
    if (res.status === 404 && allowNotFound) return null;
    if (res.status === 400 && allowNotFound) return null;
    if (!res.ok) {
      throw error(res.status >= 500 ? 503 : res.status, `Explorer service returned HTTP ${res.status}.`);
    }
    return (await res.json()) as T;
  } catch (err) {
    if (err && typeof err === 'object' && 'status' in err) throw err;
    throw error(503, 'The Block Explorer node is temporarily unavailable. Please try again shortly.');
  } finally {
    clearTimeout(timer);
  }
}

function brandText(value: string): string {
  return value
    .replace(/x11-chatscan-r11/gi, 'x11-telechain-r11')
    .replace(/chatscan-local-sealer/gi, 'telechain-sealer')
    .replace(/CrypterChat/gi, 'TeleChain')
    .replace(/ChatScan/gi, 'TeleChain')
    .replace(/\bCDCI\b/g, 'TeleChain');
}

function normalizeRecord(rec: ExplorerRecord): ExplorerRecord {
  return {
    ...rec,
    appVersion: rec.appVersion ? rec.appVersion.replace(/^cc-seed-/i, 'telechain-') : rec.appVersion
  };
}

function normalizeBlock(blk: ExplorerBlock): ExplorerBlock {
  return {
    ...blk,
    algorithm: brandText(blk.algorithm),
    sealedBy: blk.sealedBy ? brandText(blk.sealedBy) : blk.sealedBy
  };
}

function normalizeStatus(status: ExplorerStatus): ExplorerStatus {
  return {
    ...status,
    network: status.network === 'x11-local' ? 'telechain-x11' : brandText(status.network),
    chainId: status.chainId === 'x11:local' ? 'telechain:x11' : brandText(status.chainId),
    algorithm: brandText(status.algorithm),
    privacy: status.privacy
      ? { ...status.privacy, note: brandText(status.privacy.note) }
      : status.privacy
  };
}

export async function getExplorerStatus(): Promise<ExplorerStatus> {
  const data = await fetchExplorer<ExplorerStatus>('/api/v1/status');
  if (!data) throw error(503, 'Unable to read TeleChain Explorer status.');
  return normalizeStatus(data);
}

export async function getExplorerRecords(params: {
  limit?: number;
  offset?: number;
  status?: string;
  protocol?: string;
  channel?: string;
} = {}): Promise<{ total: number; limit: number; offset: number; records: ExplorerRecord[] }> {
  const qs = new URLSearchParams();
  if (params.limit != null) qs.set('limit', String(params.limit));
  if (params.offset != null) qs.set('offset', String(params.offset));
  if (params.status) qs.set('status', params.status);
  if (params.protocol) qs.set('protocol', params.protocol);
  if (params.channel) qs.set('channel', params.channel);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  const data = await fetchExplorer<{ total: number; limit: number; offset: number; records: ExplorerRecord[] }>(
    `/api/v1/records${query}`
  );
  if (!data) return { total: 0, limit: params.limit ?? 25, offset: params.offset ?? 0, records: [] };
  return { ...data, records: data.records.map(normalizeRecord) };
}

export async function getExplorerRecord(hash: string, id: string): Promise<ExplorerRecord | null> {
  const data = await fetchExplorer<{ record: ExplorerRecord }>(
    `/api/v1/records/${encodeURIComponent(hash)}/${encodeURIComponent(id)}`,
    { allowNotFound: true }
  );
  return data?.record ? normalizeRecord(data.record) : null;
}

export async function getExplorerBlocks(params: { limit?: number; offset?: number } = {}): Promise<{
  total: number;
  limit: number;
  offset: number;
  blocks: ExplorerBlock[];
}> {
  const qs = new URLSearchParams();
  if (params.limit != null) qs.set('limit', String(params.limit));
  if (params.offset != null) qs.set('offset', String(params.offset));
  const query = qs.toString() ? `?${qs.toString()}` : '';
  const data = await fetchExplorer<{ total: number; limit: number; offset: number; blocks: ExplorerBlock[] }>(
    `/api/v1/blocks${query}`
  );
  if (!data) return { total: 0, limit: params.limit ?? 10, offset: params.offset ?? 0, blocks: [] };
  return { ...data, blocks: data.blocks.map(normalizeBlock) };
}

export async function getExplorerBlock(id: string): Promise<{ block: ExplorerBlock; records: ExplorerRecord[] } | null> {
  const data = await fetchExplorer<{ block: ExplorerBlock; records: ExplorerRecord[] }>(
    `/api/v1/blocks/${encodeURIComponent(id)}`,
    { allowNotFound: true }
  );
  if (!data) return null;
  return {
    block: normalizeBlock(data.block),
    records: data.records.map(normalizeRecord)
  };
}

export async function searchExplorer(term: string): Promise<ExplorerSearchResult> {
  const data = await fetchExplorer<ExplorerSearchResult>(`/api/v1/search?q=${encodeURIComponent(term)}`);
  if (!data) return { query: term, kind: 'empty', results: [] };
  return {
    ...data,
    results: data.results.map((item) =>
      item.type === 'record'
        ? { ...item, record: normalizeRecord(item.record) }
        : { ...item, block: normalizeBlock(item.block) }
    )
  };
}

export async function getExplorerAlgorithm(): Promise<ExplorerAlgorithm | null> {
  const data = await fetchExplorer<ExplorerAlgorithm>('/api/v1/algorithm', { allowNotFound: true });
  if (!data) return null;
  return {
    ...data,
    algorithm: brandText(data.algorithm),
    note: 'TeleChain X11 11-round hashing pipeline used to derive deterministic record hashes and seal blocks.'
  };
}
