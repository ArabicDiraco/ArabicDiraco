/**
 * EVM history from public data: ERC-20 Transfer logs over plain JSON-RPC (eth_getLogs), plus
 * native-coin transfers from an Etherscan-compatible explorer API (Blockscout) when the network
 * has one. Plain JSON-RPC has no "transactions by address" call, so without an explorer API the
 * native coin's history is limited to what this wallet sent (the engine's own log).
 */
import type { ActivityItem, Asset } from '$lib/wallet-core/src/index.js';
import { addressTopic, getJson, jsonRpc, mapLimit } from './util';

const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

interface Log { transactionHash: string; blockNumber: string; topics: string[]; data: string }

/** Public RPCs cap eth_getLogs ranges; local chains are scanned from genesis. */
export async function evmTokenHistory(rpcUrl: string, asset: Asset, owner: string, opts: { fromGenesis: boolean; window?: number } = { fromGenesis: false }): Promise<ActivityItem[]> {
  const tip = Number(await jsonRpc<string>(rpcUrl, 'eth_blockNumber'));
  const from = opts.fromGenesis ? 0 : Math.max(0, tip - (opts.window ?? 5000));
  const me = addressTopic(owner);
  const base = { address: asset.token, fromBlock: '0x' + from.toString(16), toBlock: '0x' + tip.toString(16) };
  const [outLogs, inLogs] = await Promise.all([
    jsonRpc<Log[]>(rpcUrl, 'eth_getLogs', [{ ...base, topics: [TRANSFER, me] }]),
    jsonRpc<Log[]>(rpcUrl, 'eth_getLogs', [{ ...base, topics: [TRANSFER, null, me] }])
  ]);
  return withTimestamps(rpcUrl, tip, [
    ...outLogs.map((l) => ({ l, direction: 'out' as const, other: l.topics[2] })),
    ...inLogs.map((l) => ({ l, direction: 'in' as const, other: l.topics[1] }))
  ], asset);
}

async function withTimestamps(rpcUrl: string, tip: number, rows: { l: Log; direction: 'in' | 'out'; other: string }[], asset: Asset): Promise<ActivityItem[]> {
  const blocks = [...new Set(rows.map((r) => r.l.blockNumber))].slice(0, 100);
  const times = new Map<string, number>();
  await mapLimit(blocks, 4, async (b) => {
    const blk = await jsonRpc<{ timestamp: string } | null>(rpcUrl, 'eth_getBlockByNumber', [b, false]);
    if (blk) times.set(b, Number(blk.timestamp) * 1000);
  });
  return rows
    .filter((r) => times.has(r.l.blockNumber))
    .map(({ l, direction, other }) => ({
      hash: l.transactionHash,
      asset,
      amount: BigInt(l.data === '0x' ? 0 : l.data),
      direction,
      timestamp: times.get(l.blockNumber)!,
      status: 'confirmed' as const,
      confirmations: tip - Number(l.blockNumber) + 1,
      counterparty: '0x' + other.slice(-40)
    }));
}

interface ExplorerTx { hash: string; from: string; to: string; value: string; timeStamp: string; confirmations: string; isError: string }

/** Native-coin transfers via an Etherscan-compatible `?module=account&action=txlist` API. */
export async function evmNativeHistory(explorerApi: string, asset: Asset, owner: string): Promise<ActivityItem[]> {
  const url = `${explorerApi}?module=account&action=txlist&sort=desc&page=1&offset=50&address=${owner}`;
  const body = await getJson<{ status: string; result: ExplorerTx[] | string }>(url);
  if (!Array.isArray(body.result)) return [];
  const me = owner.toLowerCase();
  return body.result
    .filter((t) => t.value !== '0')
    .map((t) => {
      const out = t.from.toLowerCase() === me;
      return {
        hash: t.hash,
        asset,
        amount: BigInt(t.value),
        direction: out ? ('out' as const) : ('in' as const),
        timestamp: Number(t.timeStamp) * 1000,
        status: t.isError === '1' ? ('failed' as const) : ('confirmed' as const),
        confirmations: Number(t.confirmations) || 1,
        counterparty: out ? t.to : t.from
      };
    });
}
