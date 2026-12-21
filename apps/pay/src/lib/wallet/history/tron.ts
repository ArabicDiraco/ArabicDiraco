/**
 * TRON history. Two independent sources:
 *  - TronGrid's v1 REST API (public TRON networks): native TRX and TRC-20 transfers by account.
 *  - A node's Ethereum-compatible JSON-RPC (self-hosted java-tron, e.g. the local test chain):
 *    TRC-20 Transfer logs via eth_getLogs. A plain node has no "transactions by account" index,
 *    so without TronGrid native TRX history is limited to what this wallet sent itself.
 */
import type { ActivityItem, Asset } from '$lib/wallet-core/src/index.js';
import { base58Decode, getJson, toHex, tronToEvmHex } from './util';
import { evmTokenHistory } from './evm';

interface GridTx {
  txID: string;
  blockNumber: number;
  block_timestamp: number;
  ret?: { contractRet?: string }[];
  raw_data: { contract: { type: string; parameter: { value: { owner_address?: string; to_address?: string; amount?: number } } }[] };
}
interface GridTrc20 { transaction_id: string; from: string; to: string; value: string; block_timestamp: number }

async function tipBlock(fullNodeUrl: string): Promise<number> {
  const res = await fetch(`${fullNodeUrl}/wallet/getnowblock`, { method: 'POST' });
  const b = (await res.json()) as { block_header: { raw_data: { number: number } } };
  return b.block_header.raw_data.number;
}

const hex41 = (address: string) => toHex(base58Decode(address).slice(0, 21));

export async function tronGridHistory(api: string, fullNodeUrl: string, asset: Asset, owner: string): Promise<ActivityItem[]> {
  if (asset.token) {
    const body = await getJson<{ data: GridTrc20[] }>(`${api}/v1/accounts/${owner}/transactions/trc20?only_confirmed=true&limit=30&contract_address=${asset.token}`);
    return body.data.map((t) => {
      const out = t.from === owner;
      return { hash: t.transaction_id, asset, amount: BigInt(t.value), direction: out ? 'out' : 'in', timestamp: t.block_timestamp, status: 'confirmed', counterparty: out ? t.to : t.from } satisfies ActivityItem;
    });
  }
  const [tip, body] = await Promise.all([
    tipBlock(fullNodeUrl),
    getJson<{ data: GridTx[] }>(`${api}/v1/accounts/${owner}/transactions?only_confirmed=true&limit=30`)
  ]);
  const me = hex41(owner).toLowerCase();
  const items: ActivityItem[] = [];
  for (const t of body.data) {
    const c = t.raw_data.contract[0];
    if (c?.type !== 'TransferContract') continue;
    const v = c.parameter.value;
    const out = v.owner_address?.toLowerCase() === me;
    items.push({
      hash: t.txID,
      asset,
      amount: BigInt(v.amount ?? 0),
      direction: out ? 'out' : 'in',
      timestamp: t.block_timestamp,
      status: t.ret?.[0]?.contractRet && t.ret[0].contractRet !== 'SUCCESS' ? 'failed' : 'confirmed',
      confirmations: Math.max(1, tip - t.blockNumber + 1)
    });
  }
  return items;
}

/** TRC-20 history from a node's JSON-RPC logs (TRON logs use 20-byte EVM-style addresses). */
export async function tronLogHistory(jsonRpcUrl: string, asset: Asset, owner: string): Promise<ActivityItem[]> {
  if (!asset.token) return [];
  const rows = await evmTokenHistory(jsonRpcUrl, { ...asset, token: tronToEvmHex(asset.token) }, tronToEvmHex(owner), { fromGenesis: true });
  // Re-attach the TRON asset (base58 contract) and drop the hex counterparty.
  return rows.map(({ counterparty: _c, hash, ...r }) => ({ ...r, hash: hash.replace(/^0x/, ''), asset }));
}
