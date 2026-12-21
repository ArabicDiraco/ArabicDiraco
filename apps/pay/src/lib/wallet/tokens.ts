/**
 * Token management: look up a token's decimals (and symbol where the chain stores one) straight
 * from the chain before it can be added, so a typo'd contract never shows up as a fake balance.
 */
import type { Asset, ChainId } from '$lib/wallet-core/src/index.js';
import type { NetworkDef } from './networks';
import { jsonRpc, tronToEvmHex } from './history/util';

const SYMBOL = '0x95d89b41';
const DECIMALS = '0x313ce567';
const NAME = '0x06fdde03';

function abiString(hex: string): string {
  const h = hex.replace(/^0x/, '');
  if (h.length < 128) return '';
  const len = parseInt(h.slice(64, 128), 16);
  const bytes = h.slice(128, 128 + len * 2).match(/../g) ?? [];
  return new TextDecoder().decode(Uint8Array.from(bytes.map((b) => parseInt(b, 16)))).replace(/\0/g, '').trim();
}

export class TokenLookupError extends Error {}

export async function lookupToken(net: NetworkDef, chain: ChainId, address: string): Promise<Asset> {
  const cfg = net.chains[chain];
  const a = address.trim();
  if (!cfg) throw new TokenLookupError('That network is not available here.');
  try {
    if (cfg.kind === 'evm') {
      if (!/^0x[0-9a-fA-F]{40}$/.test(a)) throw new TokenLookupError('A token contract is 0x followed by 40 characters.');
      const rpc = cfg.rpcUrls[0];
      const call = (data: string) => jsonRpc<string>(rpc, 'eth_call', [{ to: a, data }, 'latest']);
      const dec = await call(DECIMALS);
      if (!dec || dec === '0x') throw new TokenLookupError('No token contract found at that address on this network.');
      const [sym, name] = await Promise.all([call(SYMBOL).catch(() => '0x'), call(NAME).catch(() => '0x')]);
      return { chain, token: a, decimals: Number(BigInt(dec)), symbol: abiString(sym) || 'TOKEN', name: abiString(name) || undefined };
    }
    if (cfg.kind === 'solana') {
      const r = await jsonRpc<{ value: { data: { parsed?: { type: string; info: { decimals: number } } } } | null }>(cfg.rpcUrls[0], 'getAccountInfo', [a, { encoding: 'jsonParsed' }]);
      const parsed = r.value?.data.parsed;
      if (!parsed || parsed.type !== 'mint') throw new TokenLookupError('No token mint found at that address on this network.');
      return { chain, token: a, decimals: parsed.info.decimals, symbol: 'SPL' };
    }
    if (cfg.kind === 'tron') {
      tronToEvmHex(a); // format check
      const call = async (selector: string) => {
        const res = await fetch(`${cfg.fullNodeUrl}/wallet/triggerconstantcontract`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ owner_address: a, contract_address: a, function_selector: selector, visible: true })
        });
        const body = (await res.json()) as { constant_result?: string[]; result?: { result?: boolean } };
        return body.constant_result?.[0] ?? '';
      };
      const dec = await call('decimals()');
      if (!dec) throw new TokenLookupError('No TRC-20 contract found at that address on this network.');
      const [sym, name] = await Promise.all([call('symbol()'), call('name()')]);
      return { chain, token: a, decimals: Number(BigInt('0x' + dec)), symbol: abiString(sym) || 'TRC20', name: abiString(name) || undefined };
    }
  } catch (e) {
    if (e instanceof TokenLookupError) throw e;
    throw new TokenLookupError('Could not reach the network to check that token. Try again.');
  }
  throw new TokenLookupError('Bitcoin has no tokens.');
}
