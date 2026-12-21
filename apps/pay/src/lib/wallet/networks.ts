/**
 * Diraco Pay wallet networks. Three fully separate environments:
 *
 *  - `local`   — the developer test chains in tools/wallet-devnet (Anvil, bitcoind regtest,
 *                solana-test-validator, a one-node java-tron). Addresses come from devnet.json.
 *  - `testnet` — public test networks (Sepolia, Amoy, Arbitrum Sepolia, Solana devnet, TRON Nile,
 *                Bitcoin testnet when an Electrum-WS server is configured). Test coins only.
 *  - `mainnet` — real money. Defined so it can be reviewed, but LOCKED: it is only offered when the
 *                server sets WALLET_MAINNET_ENABLED=true, which must stay off until the wallet has
 *                passed an independent security review and the regulatory work is done.
 *
 * Each environment gets its own browser storage (see storage.ts), so a seed, token list or
 * history made on one never appears on another. Pure data: no WDK import.
 */
import type { Asset, ChainId, ChainRegistry } from '$lib/wallet-core/src/index.js';

export type NetworkMode = 'local' | 'testnet' | 'mainnet';

/** Where history comes from for one chain (independent of WDK; see history/). */
export type HistorySource =
  | { kind: 'evm-rpc'; rpcUrl: string; explorerApi?: string }
  | { kind: 'solana-rpc'; rpcUrl: string }
  | { kind: 'tron'; tronGridApi?: string; jsonRpcUrl?: string; fullNodeUrl: string }
  | { kind: 'electrum'; wsUrl: string; network: 'bitcoin' | 'testnet' | 'regtest' };

export interface ChainInfo {
  readonly id: ChainId;
  readonly label: string;
  /** Native coin that pays fees on this chain. */
  readonly native: Asset;
  readonly history: HistorySource;
  /** Block explorer for links; absent on local chains. */
  readonly explorer?: { tx: string; address: string };
  /** BIP-21 / EIP-681 scheme used in payment QR codes. */
  readonly uriScheme: 'bitcoin' | 'ethereum' | 'solana' | 'tron';
  readonly evmChainId?: number;
}

export interface NetworkDef {
  readonly mode: NetworkMode;
  readonly label: string;
  readonly realMoney: boolean;
  readonly chains: ChainRegistry;
  readonly info: Partial<Record<ChainId, ChainInfo>>;
  /** Default token list (natives + USDT/USDC where they exist on that network). */
  readonly assets: readonly Asset[];
}

/** Devnet file written by tools/wallet-devnet/setup.mjs. */
export interface DevnetFile {
  ethereum: { rpc: string; chainId: number; tokens: Record<string, string> };
  polygon: { rpc: string; chainId: number; tokens: Record<string, string> };
  arbitrum: { rpc: string; chainId: number; tokens: Record<string, string> };
  solana: { rpc: string; tokens: Record<string, string> };
  tron: { rpc: string; solidity?: string; jsonRpc?: string; tokens: Record<string, string> };
  bitcoin: { electrumWs: string; network: 'regtest' };
}

const native = (symbol: string, chain: ChainId, decimals: number, name: string): Asset => ({ symbol, chain, decimals, name });
const token = (symbol: string, chain: ChainId, address: string, name: string, decimals = 6): Asset => ({ symbol, chain, token: address, decimals, name });

const NATIVES = {
  bitcoin: native('BTC', 'bitcoin', 8, 'Bitcoin'),
  ethereum: native('ETH', 'ethereum', 18, 'Ether'),
  polygon: native('POL', 'polygon', 18, 'Polygon'),
  arbitrum: native('ETH', 'arbitrum', 18, 'Ether (Arbitrum)'),
  solana: native('SOL', 'solana', 9, 'Solana'),
  tron: native('TRX', 'tron', 6, 'TRON')
} as const;

const CHAIN_LABEL: Record<string, string> = {
  bitcoin: 'Bitcoin',
  ethereum: 'Ethereum',
  polygon: 'Polygon',
  arbitrum: 'Arbitrum',
  solana: 'Solana',
  tron: 'TRON'
};
export const chainLabel = (c: ChainId) => CHAIN_LABEL[c] ?? c;

const URI: Record<string, ChainInfo['uriScheme']> = {
  bitcoin: 'bitcoin',
  ethereum: 'ethereum',
  polygon: 'ethereum',
  arbitrum: 'ethereum',
  solana: 'solana',
  tron: 'tron'
};

function info(id: ChainId, history: HistorySource, explorer?: ChainInfo['explorer'], evmChainId?: number): ChainInfo {
  return {
    id,
    label: chainLabel(id),
    native: NATIVES[id as keyof typeof NATIVES],
    history,
    uriScheme: URI[id],
    ...(explorer ? { explorer } : {}),
    ...(evmChainId !== undefined ? { evmChainId } : {})
  };
}

/** Local developer chains (tools/wallet-devnet). Needs the devnet file. */
export function localNetwork(d: DevnetFile): NetworkDef {
  const chains: ChainRegistry = {
    ethereum: { kind: 'evm', chain: 'ethereum', chainId: d.ethereum.chainId, rpcUrls: [d.ethereum.rpc] },
    polygon: { kind: 'evm', chain: 'polygon', chainId: d.polygon.chainId, rpcUrls: [d.polygon.rpc] },
    arbitrum: { kind: 'evm', chain: 'arbitrum', chainId: d.arbitrum.chainId, rpcUrls: [d.arbitrum.rpc] },
    solana: { kind: 'solana', chain: 'solana', rpcUrls: [d.solana.rpc] },
    tron: { kind: 'tron', chain: 'tron', fullNodeUrl: d.tron.rpc, ...(d.tron.solidity ? { solidityNodeUrl: d.tron.solidity } : {}) },
    bitcoin: { kind: 'btc', chain: 'bitcoin', network: 'regtest', electrumWsUrl: d.bitcoin.electrumWs, fixedFeeRate: 2 }
  };
  const assets: Asset[] = [NATIVES.bitcoin];
  for (const c of ['ethereum', 'polygon', 'arbitrum'] as const) {
    assets.push(NATIVES[c]);
    for (const [sym, addr] of Object.entries(d[c].tokens)) assets.push(token(sym, c, addr, testName(sym)));
  }
  assets.push(NATIVES.solana, ...Object.entries(d.solana.tokens).map(([s, a]) => token(s, 'solana', a, testName(s))));
  assets.push(NATIVES.tron, ...Object.entries(d.tron.tokens).map(([s, a]) => token(s, 'tron', a, testName(s))));
  return {
    mode: 'local',
    label: 'Local test chains',
    realMoney: false,
    chains,
    assets,
    info: {
      bitcoin: info('bitcoin', { kind: 'electrum', wsUrl: d.bitcoin.electrumWs, network: 'regtest' }),
      ethereum: info('ethereum', { kind: 'evm-rpc', rpcUrl: d.ethereum.rpc }, undefined, d.ethereum.chainId),
      polygon: info('polygon', { kind: 'evm-rpc', rpcUrl: d.polygon.rpc }, undefined, d.polygon.chainId),
      arbitrum: info('arbitrum', { kind: 'evm-rpc', rpcUrl: d.arbitrum.rpc }, undefined, d.arbitrum.chainId),
      solana: info('solana', { kind: 'solana-rpc', rpcUrl: d.solana.rpc }),
      tron: info('tron', { kind: 'tron', fullNodeUrl: d.tron.rpc, ...(d.tron.jsonRpc ? { jsonRpcUrl: d.tron.jsonRpc } : {}) })
    }
  };
}
const testName = (s: string) => (s === 'USDT' ? 'Test Tether USD' : s === 'USDC' ? 'Test USD Coin' : s);

/**
 * Public test networks. Token contracts are the issuers' published test deployments
 * (Circle's testnet USDC; Tether has no official Sepolia/Amoy/Arbitrum-Sepolia USDT, so none
 * is listed there). Bitcoin testnet needs an Electrum-over-WebSocket server (no universal public
 * one exists), so it is only added when one is configured.
 */
export function testNetwork(opts: { btcElectrumWs?: string } = {}): NetworkDef {
  const SEPOLIA = 'https://ethereum-sepolia-rpc.publicnode.com';
  const AMOY = 'https://rpc-amoy.polygon.technology';
  const ARB_SEPOLIA = 'https://sepolia-rollup.arbitrum.io/rpc';
  const SOL_DEVNET = 'https://api.devnet.solana.com';
  const NILE = 'https://nile.trongrid.io';
  const chains: ChainRegistry = {
    ethereum: { kind: 'evm', chain: 'ethereum', chainId: 11155111, rpcUrls: [SEPOLIA] },
    polygon: { kind: 'evm', chain: 'polygon', chainId: 80002, rpcUrls: [AMOY] },
    arbitrum: { kind: 'evm', chain: 'arbitrum', chainId: 421614, rpcUrls: [ARB_SEPOLIA] },
    solana: { kind: 'solana', chain: 'solana', rpcUrls: [SOL_DEVNET] },
    tron: { kind: 'tron', chain: 'tron', fullNodeUrl: NILE }
  };
  if (opts.btcElectrumWs) chains.bitcoin = { kind: 'btc', chain: 'bitcoin', network: 'testnet', electrumWsUrl: opts.btcElectrumWs };
  const assets: Asset[] = [
    ...(opts.btcElectrumWs ? [NATIVES.bitcoin] : []),
    NATIVES.ethereum,
    token('USDC', 'ethereum', '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238', 'USD Coin (Sepolia)'),
    NATIVES.polygon,
    token('USDC', 'polygon', '0x41E94Eb019C0762f9Bfcf9Fb1E58725BfB0e7582', 'USD Coin (Amoy)'),
    NATIVES.arbitrum,
    token('USDC', 'arbitrum', '0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d', 'USD Coin (Arbitrum Sepolia)'),
    NATIVES.solana,
    token('USDC', 'solana', '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU', 'USD Coin (devnet)'),
    NATIVES.tron,
    token('USDT', 'tron', 'TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf', 'Tether USD (Nile)')
  ];
  return {
    mode: 'testnet',
    label: 'Test networks',
    realMoney: false,
    chains,
    assets,
    info: {
      ...(opts.btcElectrumWs
        ? { bitcoin: info('bitcoin', { kind: 'electrum', wsUrl: opts.btcElectrumWs, network: 'testnet' }, { tx: 'https://mempool.space/testnet/tx/', address: 'https://mempool.space/testnet/address/' }) }
        : {}),
      ethereum: info('ethereum', { kind: 'evm-rpc', rpcUrl: SEPOLIA, explorerApi: 'https://eth-sepolia.blockscout.com/api' }, { tx: 'https://sepolia.etherscan.io/tx/', address: 'https://sepolia.etherscan.io/address/' }, 11155111),
      polygon: info('polygon', { kind: 'evm-rpc', rpcUrl: AMOY }, { tx: 'https://amoy.polygonscan.com/tx/', address: 'https://amoy.polygonscan.com/address/' }, 80002),
      arbitrum: info('arbitrum', { kind: 'evm-rpc', rpcUrl: ARB_SEPOLIA, explorerApi: 'https://arbitrum-sepolia.blockscout.com/api' }, { tx: 'https://sepolia.arbiscan.io/tx/', address: 'https://sepolia.arbiscan.io/address/' }, 421614),
      solana: info('solana', { kind: 'solana-rpc', rpcUrl: SOL_DEVNET }, { tx: 'https://explorer.solana.com/tx/', address: 'https://explorer.solana.com/address/' }),
      tron: info('tron', { kind: 'tron', fullNodeUrl: NILE, tronGridApi: NILE }, { tx: 'https://nile.tronscan.org/#/transaction/', address: 'https://nile.tronscan.org/#/address/' })
    }
  };
}

/**
 * Mainnet (real money). Contract addresses are the issuers' canonical deployments.
 * Never offered unless WALLET_MAINNET_ENABLED=true on the server; see WALLET.md before changing.
 */
export function mainNetwork(opts: { btcElectrumWs?: string; rpc?: Partial<Record<ChainId, string>> } = {}): NetworkDef {
  const r = opts.rpc ?? {};
  const ETH = r.ethereum ?? 'https://ethereum-rpc.publicnode.com';
  const POLY = r.polygon ?? 'https://polygon-bor-rpc.publicnode.com';
  const ARB = r.arbitrum ?? 'https://arb1.arbitrum.io/rpc';
  const SOL = r.solana ?? 'https://solana-rpc.publicnode.com';
  const TRON = r.tron ?? 'https://api.trongrid.io';
  const chains: ChainRegistry = {
    ethereum: { kind: 'evm', chain: 'ethereum', chainId: 1, rpcUrls: [ETH] },
    polygon: { kind: 'evm', chain: 'polygon', chainId: 137, rpcUrls: [POLY] },
    arbitrum: { kind: 'evm', chain: 'arbitrum', chainId: 42161, rpcUrls: [ARB] },
    solana: { kind: 'solana', chain: 'solana', rpcUrls: [SOL] },
    tron: { kind: 'tron', chain: 'tron', fullNodeUrl: TRON, transferMaxFee: 50_000_000 }
  };
  if (opts.btcElectrumWs) chains.bitcoin = { kind: 'btc', chain: 'bitcoin', network: 'bitcoin', electrumWsUrl: opts.btcElectrumWs };
  const assets: Asset[] = [
    ...(opts.btcElectrumWs ? [NATIVES.bitcoin] : []),
    NATIVES.ethereum,
    token('USDT', 'ethereum', '0xdAC17F958D2ee523a2206206994597C13D831ec7', 'Tether USD'),
    token('USDC', 'ethereum', '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', 'USD Coin'),
    NATIVES.polygon,
    token('USDT', 'polygon', '0xc2132D05D31c914a87C6611C10748AEb04B58e8F', 'Tether USD'),
    token('USDC', 'polygon', '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359', 'USD Coin'),
    NATIVES.arbitrum,
    token('USDT', 'arbitrum', '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9', 'Tether USD (USD₮0)'),
    token('USDC', 'arbitrum', '0xaf88d065e77c8cC2239327C5EDb3A432268e5831', 'USD Coin'),
    NATIVES.solana,
    token('USDT', 'solana', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', 'Tether USD'),
    token('USDC', 'solana', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'USD Coin'),
    NATIVES.tron,
    token('USDT', 'tron', 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t', 'Tether USD')
  ];
  return {
    mode: 'mainnet',
    label: 'Mainnet (real money)',
    realMoney: true,
    chains,
    assets,
    info: {
      ...(opts.btcElectrumWs
        ? { bitcoin: info('bitcoin', { kind: 'electrum', wsUrl: opts.btcElectrumWs, network: 'bitcoin' }, { tx: 'https://mempool.space/tx/', address: 'https://mempool.space/address/' }) }
        : {}),
      ethereum: info('ethereum', { kind: 'evm-rpc', rpcUrl: ETH, explorerApi: 'https://eth.blockscout.com/api' }, { tx: 'https://etherscan.io/tx/', address: 'https://etherscan.io/address/' }, 1),
      polygon: info('polygon', { kind: 'evm-rpc', rpcUrl: POLY, explorerApi: 'https://polygon.blockscout.com/api' }, { tx: 'https://polygonscan.com/tx/', address: 'https://polygonscan.com/address/' }, 137),
      arbitrum: info('arbitrum', { kind: 'evm-rpc', rpcUrl: ARB, explorerApi: 'https://arbitrum.blockscout.com/api' }, { tx: 'https://arbiscan.io/tx/', address: 'https://arbiscan.io/address/' }, 42161),
      solana: info('solana', { kind: 'solana-rpc', rpcUrl: SOL }, { tx: 'https://explorer.solana.com/tx/', address: 'https://explorer.solana.com/address/' }),
      tron: info('tron', { kind: 'tron', fullNodeUrl: TRON, tronGridApi: TRON }, { tx: 'https://tronscan.org/#/transaction/', address: 'https://tronscan.org/#/address/' })
    }
  };
}

/** What the server tells the page: which environments exist on this deployment. */
export interface WalletSettings {
  readonly modes: NetworkMode[];
  readonly devnet: DevnetFile | null;
  readonly btcTestnetElectrumWs: string | null;
  readonly btcMainnetElectrumWs: string | null;
  readonly mainnetRpc: Partial<Record<ChainId, string>>;
}

export function buildNetwork(mode: NetworkMode, s: WalletSettings): NetworkDef {
  if (mode === 'local') {
    if (!s.devnet) throw new Error('local test chains are not configured');
    return localNetwork(s.devnet);
  }
  if (mode === 'testnet') return testNetwork(s.btcTestnetElectrumWs ? { btcElectrumWs: s.btcTestnetElectrumWs } : {});
  if (!s.modes.includes('mainnet')) throw new Error('mainnet is locked on this deployment');
  return mainNetwork({ ...(s.btcMainnetElectrumWs ? { btcElectrumWs: s.btcMainnetElectrumWs } : {}), rpc: s.mainnetRpc });
}

/** Stable key for an asset across the app (chain + contract, or chain + native). */
export const assetKey = (a: Asset) => `${a.chain}:${a.token ?? 'native'}`;
