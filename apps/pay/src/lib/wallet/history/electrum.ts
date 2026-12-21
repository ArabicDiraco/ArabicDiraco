/**
 * Bitcoin history straight from an Electrum server over WebSocket (the same server WDK uses
 * for balances): scripthash history, verbose transactions and the chain tip. Supports native
 * SegWit (bech32 P2WPKH/P2WSH) and Taproot (bech32m) addresses, which is what WDK derives.
 */
import type { ActivityItem, Asset } from '$lib/wallet-core/src/index.js';
import { decimalToUnits, toHex } from './util';

const CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';

/** Decode a segwit address into its witness version and program. */
export function decodeSegwit(address: string): { version: number; program: Uint8Array } {
  const a = address.toLowerCase();
  const pos = a.lastIndexOf('1');
  const data = [...a.slice(pos + 1)].map((c) => {
    const v = CHARSET.indexOf(c);
    if (v < 0) throw new Error('invalid bech32 character');
    return v;
  });
  const words = data.slice(0, -6); // drop checksum (validated by the wallet that derived it)
  const version = words[0];
  let acc = 0;
  let bits = 0;
  const out: number[] = [];
  for (const w of words.slice(1)) {
    acc = (acc << 5) | w;
    bits += 5;
    while (bits >= 8) {
      bits -= 8;
      out.push((acc >> bits) & 0xff);
    }
  }
  return { version, program: Uint8Array.from(out) };
}

export async function scriptHash(address: string): Promise<string> {
  const { version, program } = decodeSegwit(address);
  const script = new Uint8Array(2 + program.length);
  script[0] = version === 0 ? 0 : 0x50 + version;
  script[1] = program.length;
  script.set(program, 2);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', script));
  return toHex(digest.reverse());
}

class ElectrumWs {
  #ws: WebSocket;
  #id = 0;
  #pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  #open: Promise<void>;
  constructor(url: string) {
    this.#ws = new WebSocket(url);
    this.#open = new Promise((resolve, reject) => {
      this.#ws.onopen = () => resolve();
      this.#ws.onerror = () => reject(new Error('electrum connection failed'));
    });
    this.#ws.onmessage = (ev) => {
      for (const line of String(ev.data).split('\n')) {
        if (!line.trim()) continue;
        const msg = JSON.parse(line) as { id?: number; result?: unknown; error?: { message: string } };
        const p = msg.id !== undefined ? this.#pending.get(msg.id) : undefined;
        if (!p) continue;
        this.#pending.delete(msg.id!);
        if (msg.error) p.reject(new Error(msg.error.message));
        else p.resolve(msg.result);
      }
    };
  }
  async call<T>(method: string, params: unknown[] = []): Promise<T> {
    await this.#open;
    const id = ++this.#id;
    return new Promise<T>((resolve, reject) => {
      this.#pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
      this.#ws.send(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });
  }
  close() {
    this.#ws.close();
  }
}

interface VerboseTx {
  txid: string;
  time?: number;
  vin: { txid?: string; vout?: number; coinbase?: string }[];
  vout: { value: number | string; n: number; scriptPubKey: { address?: string } }[];
}

export async function electrumHistory(wsUrl: string, asset: Asset, owner: string): Promise<ActivityItem[]> {
  const el = new ElectrumWs(wsUrl);
  try {
    await el.call('server.version', ['diraco-pay', '1.4']);
    const tip = (await el.call<{ height: number }>('blockchain.headers.subscribe')).height;
    const hist = (await el.call<{ tx_hash: string; height: number }[]>('blockchain.scripthash.get_history', [await scriptHash(owner)])).slice(-30);
    const txCache = new Map<string, VerboseTx>();
    const getTx = async (id: string) => {
      if (!txCache.has(id)) txCache.set(id, await el.call<VerboseTx>('blockchain.transaction.get', [id, true]));
      return txCache.get(id)!;
    };
    const items: ActivityItem[] = [];
    for (const h of hist) {
      const tx = await getTx(h.tx_hash);
      let received = 0n;
      for (const o of tx.vout) if (o.scriptPubKey.address === owner) received += decimalToUnits(String(o.value), 8);
      let spent = 0n;
      for (const i of tx.vin) {
        if (!i.txid || i.vout === undefined) continue;
        const prev = (await getTx(i.txid)).vout[i.vout];
        if (prev?.scriptPubKey.address === owner) spent += decimalToUnits(String(prev.value), 8);
      }
      const net = received - spent;
      if (net === 0n) continue;
      const confirmed = h.height > 0;
      items.push({
        hash: tx.txid,
        asset,
        amount: net < 0n ? -net : net,
        direction: net < 0n ? 'out' : 'in',
        timestamp: (tx.time ?? Math.floor(Date.now() / 1000)) * 1000,
        status: confirmed ? 'confirmed' : 'pending',
        confirmations: confirmed ? tip - h.height + 1 : 0
      });
    }
    return items;
  } finally {
    el.close();
  }
}
