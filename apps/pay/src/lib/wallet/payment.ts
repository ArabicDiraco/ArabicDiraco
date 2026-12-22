/**
 * Payment-request URIs for receive QR codes, and parsing of scanned/pasted codes.
 * Bitcoin BIP-21, Ethereum-family EIP-681 (with chain id, ERC-20 `transfer`), Solana Pay,
 * and the common `tron:` form. Amounts are decimal strings, converted with integer math only.
 * Build logic adapted from wdk-wallet-web (MIT, © 2026 cryptoyasenka) apps/next/src/lib/paymentRequest.ts;
 * TRON and parsing are Diraco Pay additions.
 */
import type { Asset, ChainId } from '$lib/wallet-core/src/index.js';

const ADDRESS_NAME: Record<string, string> = { bitcoin: 'Bitcoin', ethereum: 'Ethereum (EVM)', polygon: 'Polygon (EVM)', arbitrum: 'Arbitrum (EVM)', base: 'Base (EVM)', bnb: 'BNB Chain (EVM)', solana: 'Solana', tron: 'TRON' };

export class AmountError extends Error {}
export class RecipientError extends Error {}

/** Address format check per chain (the chain checks the rest when the transaction is built). */
export function checkRecipient(address: string, chain: ChainId): string {
  const a = address.trim();
  if (!a) throw new RecipientError('Enter a recipient address.');
  const ok =
    chain === 'bitcoin'
      ? /^(bc1|tb1|bcrt1)[a-z0-9]{8,87}$/i.test(a) || /^[123mn][1-9A-HJ-NP-Za-km-z]{25,34}$/.test(a)
      : chain === 'solana'
        ? /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a)
        : chain === 'tron'
          ? /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(a)
          : /^0x[0-9a-fA-F]{40}$/.test(a);
  if (!ok) throw new RecipientError(`That is not a valid ${ADDRESS_NAME[chain] ?? chain} address.`);
  return a;
}

export function toUnits(decimal: string, decimals: number): bigint {
  const t = decimal.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(t)) throw new AmountError('Enter an amount, like 12.50.');
  const [whole, frac = ''] = t.split('.');
  if (frac.length > decimals) throw new AmountError(`At most ${decimals} decimals for this coin.`);
  const v = BigInt(whole + frac.padEnd(decimals, '0'));
  if (v <= 0n) throw new AmountError('The amount must be more than zero.');
  return v;
}

export function fromUnits(v: bigint, decimals: number, maxFrac = decimals): string {
  const neg = v < 0n;
  const s = (neg ? -v : v).toString().padStart(decimals + 1, '0');
  const whole = s.slice(0, s.length - decimals);
  let frac = decimals ? s.slice(s.length - decimals) : '';
  frac = frac.slice(0, maxFrac).replace(/0+$/, '');
  return (neg ? '-' : '') + Number(whole).toLocaleString('en-US') + (frac ? '.' + frac : '');
}

export function buildPaymentUri(asset: Asset, address: string, opts: { amount?: string; evmChainId?: number } = {}): string {
  const to = checkRecipient(address, asset.chain);
  const amount = opts.amount?.trim() ? opts.amount.trim() : undefined;
  const minor = amount ? toUnits(amount, asset.decimals) : null;
  const q = (p: Record<string, string | undefined>) => {
    const s = new URLSearchParams(Object.entries(p).filter((e): e is [string, string] => e[1] !== undefined)).toString();
    return s ? `?${s}` : '';
  };
  switch (asset.chain) {
    case 'bitcoin':
      return `bitcoin:${to}${q({ amount })}`;
    case 'solana':
      return `solana:${to}${q({ amount, 'spl-token': asset.token })}`;
    case 'tron':
      return `tron:${to}${q({ amount, token: asset.token })}`;
    default: {
      const id = opts.evmChainId ? `@${opts.evmChainId}` : '';
      if (asset.token) return `ethereum:${asset.token}${id}/transfer${q({ address: to, uint256: minor?.toString() })}`;
      return `ethereum:${to}${id}${q({ value: minor?.toString() })}`;
    }
  }
}

export interface ParsedRequest {
  address: string;
  /** Decimal amount, when the code carried one. */
  amount?: string;
  /** Token contract / mint named in the code, when any. */
  token?: string;
  scheme?: 'bitcoin' | 'ethereum' | 'solana' | 'tron';
  evmChainId?: number;
}

/** Parse a scanned or pasted code: a bare address or one of the URI forms above. */
export function parsePaymentRequest(raw: string, decimalsFor?: (token: string | undefined) => number | undefined): ParsedRequest {
  const text = raw.trim();
  const m = /^(bitcoin|ethereum|solana|tron):(?:pay-)?([^?]*)(?:\?(.*))?$/i.exec(text);
  if (!m) return { address: text };
  const scheme = m[1].toLowerCase() as ParsedRequest['scheme'];
  const params = new URLSearchParams(m[3] ?? '');
  let path = m[2];
  if (scheme === 'ethereum') {
    const [target, fn] = path.split('/');
    const [addr, chain] = target.split('@');
    const evmChainId = chain ? Number(chain) : undefined;
    if (fn === 'transfer') {
      const units = params.get('uint256');
      const dec = decimalsFor?.(addr);
      return {
        scheme,
        token: addr,
        address: params.get('address') ?? '',
        ...(units && dec !== undefined ? { amount: unitsToDecimal(units, dec) } : {}),
        ...(evmChainId ? { evmChainId } : {})
      };
    }
    path = addr;
    const value = params.get('value');
    return { scheme, address: path, ...(value ? { amount: unitsToDecimal(value, 18) } : {}), ...(evmChainId ? { evmChainId } : {}) };
  }
  const token = params.get('spl-token') ?? params.get('token') ?? undefined;
  const amount = params.get('amount') ?? undefined;
  return { scheme, address: path, ...(amount ? { amount } : {}), ...(token ? { token } : {}) };
}

function unitsToDecimal(units: string, decimals: number): string {
  const v = BigInt(units.includes('e') ? Number(units).toFixed(0) : units);
  const s = v.toString().padStart(decimals + 1, '0');
  const frac = s.slice(s.length - decimals).replace(/0+$/, '');
  return s.slice(0, s.length - decimals) + (frac ? '.' + frac : '');
}
