/**
 * Solana history over plain JSON-RPC: getSignaturesForAddress + getTransaction (jsonParsed).
 * SOL deltas come from pre/post balances of the owner account; SPL deltas from the owner's
 * token-account balances for the mint (incoming SPL transfers touch the token account, not the
 * owner, so the token accounts are scanned too).
 */
import type { ActivityItem, Asset } from '$lib/wallet-core/src/index.js';
import { jsonRpc, mapLimit } from './util';

interface SigInfo { signature: string; slot: number; err: unknown; blockTime: number | null }
interface ParsedTx {
  slot: number;
  blockTime: number | null;
  meta: {
    err: unknown;
    fee: number;
    preBalances: number[];
    postBalances: number[];
    preTokenBalances?: TokBal[];
    postTokenBalances?: TokBal[];
  } | null;
  transaction: { message: { accountKeys: { pubkey: string }[] } };
}
interface TokBal { accountIndex: number; mint: string; owner?: string; uiTokenAmount: { amount: string } }

const LIMIT = 25;

export async function solanaHistory(rpcUrl: string, asset: Asset, owner: string): Promise<ActivityItem[]> {
  const tip = await jsonRpc<number>(rpcUrl, 'getSlot', [{ commitment: 'confirmed' }]);
  const addresses = asset.token ? await tokenAccounts(rpcUrl, owner, asset.token) : [owner];
  const sigs = new Map<string, SigInfo>();
  for (const a of addresses) {
    for (const s of await jsonRpc<SigInfo[]>(rpcUrl, 'getSignaturesForAddress', [a, { limit: LIMIT, commitment: 'confirmed' }])) sigs.set(s.signature, s);
  }
  const rows = await mapLimit([...sigs.values()], 4, async (s) => {
    const tx = await jsonRpc<ParsedTx | null>(rpcUrl, 'getTransaction', [s.signature, { encoding: 'jsonParsed', commitment: 'confirmed', maxSupportedTransactionVersion: 0 }]);
    if (!tx?.meta) return null;
    const delta = asset.token ? tokenDelta(tx, owner, asset.token) : solDelta(tx, owner);
    if (delta === 0n) return null;
    const out = delta < 0n;
    // An outgoing SOL delta includes the fee the owner paid; show the amount sent.
    const amount = out && !asset.token ? -delta - BigInt(tx.meta.fee) : out ? -delta : delta;
    if (amount <= 0n) return null;
    const item: ActivityItem = {
      hash: s.signature,
      asset,
      amount,
      direction: out ? 'out' : 'in',
      timestamp: (tx.blockTime ?? s.blockTime ?? 0) * 1000,
      status: tx.meta.err ? 'failed' : 'confirmed',
      confirmations: Math.max(1, tip - tx.slot + 1)
    };
    return item;
  });
  return rows.filter((r): r is ActivityItem => r !== null);
}

async function tokenAccounts(rpcUrl: string, owner: string, mint: string): Promise<string[]> {
  const r = await jsonRpc<{ value: { pubkey: string }[] }>(rpcUrl, 'getTokenAccountsByOwner', [owner, { mint }, { encoding: 'jsonParsed' }]);
  return r.value.map((v) => v.pubkey);
}

function solDelta(tx: ParsedTx, owner: string): bigint {
  const i = tx.transaction.message.accountKeys.findIndex((k) => k.pubkey === owner);
  if (i < 0 || !tx.meta) return 0n;
  return BigInt(tx.meta.postBalances[i]) - BigInt(tx.meta.preBalances[i]);
}

function tokenDelta(tx: ParsedTx, owner: string, mint: string): bigint {
  const sum = (list: TokBal[] | undefined) =>
    (list ?? []).filter((b) => b.mint === mint && b.owner === owner).reduce((t, b) => t + BigInt(b.uiTokenAmount.amount), 0n);
  return sum(tx.meta?.postTokenBalances) - sum(tx.meta?.preTokenBalances);
}
