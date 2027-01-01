import {
  getMergedBlocks,
  getMergedRecords,
  getMergedStatus,
  getRecordByRef,
  searchChatScan,
  type ChatBlock
} from './chatscanEngine';

export type { ChatBlock };

export interface ChatRecord {
  ref: string;
  hash: string;
  id: number;
  commitment: string;
  ciphertextHash: string;
  size: number;
  protocol: string;
  protocolLabel: string;
  channelHash?: string;
  fee?: number;
  appVersion?: string;
  status: 'confirmed' | 'pending' | 'rejected';
  rejectionReason?: string | null;
  receivedAt: string;
  confirmedAt?: string | null;
  blockHeight?: number | null;
  blockHash?: string | null;
  indexInBlock?: number | null;
  anchor?: {
    txid?: string;
    confirmations?: number;
    blockHeight?: number;
    finality?: string;
  } | null;
  encrypted: boolean;
  contentAvailable: boolean;
}

export interface NetworkStatus {
  network: string;
  chainId: string;
  backend: string;
  algorithm: string;
  algorithmRounds?: string[];
  status: string;
  chain?: {
    backend: string;
    reachable: boolean;
    error?: string | null;
    chain: string;
    algorithm: string;
    blocks?: number;
    headers?: number;
    bestBlockHash?: string;
    tipTime?: number;
    difficulty?: number;
    peers?: number;
    subversion?: string;
  };
  height?: number;
  tipHash?: string;
  blocks?: number;
  fee?: {
    baseUsd: number;
    estimateUsd: number;
    pressure: number;
  };
  unconfirmed?: {
    count: number;
    bytes: number;
  };
  throughput?: {
    records: number;
    tps: number;
  };
  last24h?: {
    records: number;
    bytes: number;
    fees: number;
  };
  perRecord?: {
    averageSizeBytes: number;
    averageFee: number;
    confirmed: number;
    rejected: number;
    anchored: number;
    chainlocked: number;
  };
  privacy?: {
    contentIndexed: boolean;
    note: string;
  };
  contentRejections?: number;
}

export async function fetchExplorerStatus(): Promise<NetworkStatus> {
  return getMergedStatus();
}

export async function fetchExplorerRecords(
  limit = 30,
  offset = 0
): Promise<{ total: number; limit: number; offset: number; records: ChatRecord[] }> {
  return getMergedRecords(limit, offset);
}

export async function fetchExplorerBlocks(limit = 20): Promise<ChatBlock[]> {
  return getMergedBlocks(limit);
}

export async function fetchExplorerRecordByRef(ref: string): Promise<ChatRecord | null> {
  return getRecordByRef(ref);
}

export async function searchExplorer(
  q: string
): Promise<{ query: string; results: ChatRecord[]; blocks: ChatBlock[] }> {
  return searchChatScan(q);
}
