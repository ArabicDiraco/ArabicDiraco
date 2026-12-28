/**
 * Which wallet environments this deployment offers. Read from server env only; nothing about
 * a user's keys or balances passes through here.
 *
 *   WALLET_TESTNET=false           hide public test networks (on by default)
 *   WALLET_DEVNET_FILE=/path.json  offer the local test chains (tools/wallet-devnet); dev only
 *   WALLET_BTC_TESTNET_ELECTRUM_WS wss://… Electrum-over-WebSocket server for Bitcoin testnet
 *   WALLET_MAINNET_ENABLED=true    offer mainnet (REAL MONEY). Must stay unset until the wallet has
 *                                  passed an independent security review and the regulatory work
 *                                  is done (see WALLET.md). Its RPCs: WALLET_MAINNET_RPC_<CHAIN>,
 *                                  WALLET_BTC_MAINNET_ELECTRUM_WS.
 */
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { env } from '$env/dynamic/private';
import type { ChainId } from '$lib/wallet-core/src/index.js';
import type { DevnetFile, NetworkMode, WalletSettings } from '$lib/wallet/networks';

function readDevnet(): DevnetFile | null {
  const file = env.WALLET_DEVNET_FILE;
  if (!file) return null;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as DevnetFile;
  } catch {
    return null;
  }
}

export function walletSettings(): WalletSettings {
  const devnet = readDevnet();
  const modes: NetworkMode[] = [];
  if (env.WALLET_TESTNET !== 'false') modes.push('testnet');
  if (devnet) modes.push('local');
  if (env.WALLET_MAINNET_ENABLED === 'true') modes.push('mainnet');
  const mainnetRpc: Partial<Record<ChainId, string>> = {};
  for (const c of ['ethereum', 'polygon', 'arbitrum', 'base', 'bnb', 'solana', 'tron'] as const) {
    const v = env[`WALLET_MAINNET_RPC_${c.toUpperCase()}`];
    if (v) mainnetRpc[c] = v;
  }
  return {
    modes,
    devnet,
    btcTestnetElectrumWs: env.WALLET_BTC_TESTNET_ELECTRUM_WS || null,
    btcMainnetElectrumWs: env.WALLET_BTC_MAINNET_ELECTRUM_WS || null,
    mainnetRpc
  };
}

/** Opaque per-user key for the browser database name (the raw account id is not needed there). */
export const walletUserKey = (userId: string) => createHash('sha256').update(`diraco-wallet:${userId}`).digest('hex').slice(0, 24);
