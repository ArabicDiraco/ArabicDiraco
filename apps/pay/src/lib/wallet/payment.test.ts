import { describe, it, expect } from 'vitest';
import { buildPaymentUri, parsePaymentRequest, toUnits, fromUnits, checkRecipient, AmountError } from './payment';
import { decodeSegwit } from './history/electrum';
import { tronToEvmHex } from './history/util';

const usdcEth = { symbol: 'USDC', chain: 'ethereum' as const, token: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', decimals: 6 };
const eth = { symbol: 'ETH', chain: 'ethereum' as const, decimals: 18 };

describe('payment requests', () => {
  it('builds and parses an ERC-20 transfer request (EIP-681)', () => {
    const uri = buildPaymentUri(usdcEth, '0x000000000000000000000000000000000000dEaD', { amount: '12.5', evmChainId: 1 });
    expect(uri).toBe('ethereum:0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48@1/transfer?address=0x000000000000000000000000000000000000dEaD&uint256=12500000');
    expect(parsePaymentRequest(uri, () => 6)).toEqual({ scheme: 'ethereum', token: usdcEth.token, address: '0x000000000000000000000000000000000000dEaD', amount: '12.5', evmChainId: 1 });
  });
  it('builds native ETH, BTC, Solana and TRON requests', () => {
    expect(buildPaymentUri(eth, '0x000000000000000000000000000000000000dEaD', { amount: '0.1' })).toBe('ethereum:0x000000000000000000000000000000000000dEaD?value=100000000000000000');
    expect(buildPaymentUri({ symbol: 'BTC', chain: 'bitcoin', decimals: 8 }, 'bcrt1qw508d6qejxtdg4y5r3zarvary0c5xw7kygt080', { amount: '0.01' })).toBe('bitcoin:bcrt1qw508d6qejxtdg4y5r3zarvary0c5xw7kygt080?amount=0.01');
    expect(buildPaymentUri({ symbol: 'USDT', chain: 'tron', token: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t', decimals: 6 }, 'TLa2f6VPqDgRE67v1736s7bJ8Ray5wYjU7')).toBe('tron:TLa2f6VPqDgRE67v1736s7bJ8Ray5wYjU7?token=TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t');
    const sol = parsePaymentRequest('solana:9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin?amount=2&spl-token=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v');
    expect(sol).toEqual({ scheme: 'solana', address: '9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin', amount: '2', token: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' });
  });
  it('passes a bare address through', () => {
    expect(parsePaymentRequest('  TLa2f6VPqDgRE67v1736s7bJ8Ray5wYjU7 ')).toEqual({ address: 'TLa2f6VPqDgRE67v1736s7bJ8Ray5wYjU7' });
  });
  it('converts amounts with integer math only', () => {
    expect(toUnits('0.1', 18)).toBe(100000000000000000n);
    expect(toUnits('1,5', 6)).toBe(1500000n);
    expect(() => toUnits('0.0000001', 6)).toThrow(AmountError);
    expect(() => toUnits('0', 6)).toThrow(AmountError);
    expect(fromUnits(1234567890n, 6)).toBe('1,234.56789');
  });
  it('checks recipient formats per chain', () => {
    expect(() => checkRecipient('0x123', 'polygon')).toThrow();
    expect(() => checkRecipient('0x000000000000000000000000000000000000dEaD', 'tron')).toThrow();
    expect(checkRecipient('TLa2f6VPqDgRE67v1736s7bJ8Ray5wYjU7', 'tron')).toBe('TLa2f6VPqDgRE67v1736s7bJ8Ray5wYjU7');
  });
});

describe('history helpers', () => {
  it('decodes a segwit address to its program (BIP-173 test vector)', () => {
    const { version, program } = decodeSegwit('BC1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KV8F3T4');
    expect(version).toBe(0);
    expect(Buffer.from(program).toString('hex')).toBe('751e76e8199196d454941c45d1b3a323f1433bd6');
  });
  it('turns a TRON address into its 20-byte hex form', () => {
    expect(tronToEvmHex('TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t')).toBe('0xa614f803b6fd780986a42c78ec9c7f77e6ded13c');
  });
});
