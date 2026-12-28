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
import type { Asset, ChainId, ChainRegistry, EvmChainConfig } from '$lib/wallet-core/src/index.js';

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
  ethereum: DevnetEvm;
  polygon?: DevnetEvm;
  arbitrum?: DevnetEvm;
  solana?: { rpc: string; tokens: Record<string, string> };
  tron?: { rpc: string; solidity?: string; jsonRpc?: string; tokens: Record<string, string> };
  bitcoin?: { electrumWs: string; network: 'regtest' };
}
interface DevnetEvm {
  rpc: string;
  chainId: number;
  tokens: Record<string, string>;
  /** Written by tools/wallet-defi: the real Uniswap v3 and Aave v3 contracts, deployed locally. */
  defi?: { uniswap?: Uniswap; aave?: { pool: string; tokens: string[] } };
}
type Defi = NonNullable<EvmChainConfig['defi']>;
type Uniswap = NonNullable<Defi['uniswap']>;

const native = (symbol: string, chain: ChainId, decimals: number, name: string): Asset => ({ symbol, chain, decimals, name });
const token = (symbol: string, chain: ChainId, address: string, name: string, decimals = 6): Asset => ({ symbol, chain, token: address, decimals, name });

const NATIVES = {
  bitcoin: native('BTC', 'bitcoin', 8, 'Bitcoin'),
  ethereum: native('ETH', 'ethereum', 18, 'Ether'),
  polygon: native('POL', 'polygon', 18, 'Polygon'),
  arbitrum: native('ETH', 'arbitrum', 18, 'Ether (Arbitrum)'),
  solana: native('SOL', 'solana', 9, 'Solana'),
  tron: native('TRX', 'tron', 6, 'TRON'),
  bnb: native('BNB', 'bnb', 18, 'BNB'),
  base: native('ETH', 'base', 18, 'Ether (Base)')
} as const;

const CHAIN_LABEL: Record<string, string> = {
  bitcoin: 'Bitcoin',
  ethereum: 'Ethereum',
  polygon: 'Polygon',
  arbitrum: 'Arbitrum',
  solana: 'Solana',
  tron: 'TRON',
  bnb: 'BNB Chain',
  base: 'Base'
};
export const chainLabel = (c: ChainId) => CHAIN_LABEL[c] ?? c;

const URI: Record<string, ChainInfo['uriScheme']> = {
  bitcoin: 'bitcoin',
  ethereum: 'ethereum',
  polygon: 'ethereum',
  arbitrum: 'ethereum',
  solana: 'solana',
  tron: 'tron',
  bnb: 'ethereum',
  base: 'ethereum'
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
  const chains: ChainRegistry = {};
  const chainInfo: NetworkDef['info'] = {};
  const assets: Asset[] = [];
  const testTokens = (c: ChainId, tokens: Record<string, string>) => Object.entries(tokens).map(([s, a]) => token(s, c, a, testName(s)));
  if (d.bitcoin) {
    chains.bitcoin = { kind: 'btc', chain: 'bitcoin', network: 'regtest', electrumWsUrl: d.bitcoin.electrumWs, fixedFeeRate: 2 };
    chainInfo.bitcoin = info('bitcoin', { kind: 'electrum', wsUrl: d.bitcoin.electrumWs, network: 'regtest' });
    assets.push(NATIVES.bitcoin);
  }
  for (const c of ['ethereum', 'polygon', 'arbitrum'] as const) {
    const e = d[c];
    if (!e) continue;
    const tokens = testTokens(c, e.tokens);
    const defi: Defi | undefined = e.defi && {
      ...(e.defi.uniswap ? { uniswap: e.defi.uniswap } : {}),
      ...(e.defi.aave ? { aave: { pool: e.defi.aave.pool, assets: tokens.filter((t) => e.defi!.aave!.tokens.includes(t.token!)) } } : {})
    };
    chains[c] = { kind: 'evm', chain: c, chainId: e.chainId, rpcUrls: [e.rpc], ...(defi ? { defi } : {}) };
    chainInfo[c] = info(c, { kind: 'evm-rpc', rpcUrl: e.rpc }, undefined, e.chainId);
    assets.push(NATIVES[c], ...tokens);
  }
  if (d.solana) {
    chains.solana = { kind: 'solana', chain: 'solana', rpcUrls: [d.solana.rpc] };
    chainInfo.solana = info('solana', { kind: 'solana-rpc', rpcUrl: d.solana.rpc });
    assets.push(NATIVES.solana, ...testTokens('solana', d.solana.tokens));
  }
  if (d.tron) {
    chains.tron = { kind: 'tron', chain: 'tron', fullNodeUrl: d.tron.rpc, ...(d.tron.solidity ? { solidityNodeUrl: d.tron.solidity } : {}) };
    chainInfo.tron = info('tron', { kind: 'tron', fullNodeUrl: d.tron.rpc, ...(d.tron.jsonRpc ? { jsonRpcUrl: d.tron.jsonRpc } : {}) });
    assets.push(NATIVES.tron, ...testTokens('tron', d.tron.tokens));
  }
  return { mode: 'local', label: 'Local test chains', realMoney: false, chains, assets, info: chainInfo };
}
const testName = (s: string) => (s === 'USDT' ? 'Test Tether USD' : s === 'USDC' ? 'Test USD Coin' : s);

/**
 * The DeFi contracts the wallet may call: Uniswap v3 (QuoterV2, SwapRouter02) from Uniswap's
 * published deployment tables, Aave v3 pools from Aave's address book (@bgd-labs/aave-address-book).
 * tools/wallet-defi/check-addresses.mjs compares these with the published lists.
 */
const uniswap = (quoter: string, router: string, wrappedNative: string): Uniswap => ({ quoter, router, wrappedNative });
/** Same addresses on Ethereum, Polygon and Arbitrum. */
const UNI_QUOTER = '0x61fFE014bA17989E743c5F6cB21bF9697530B21e';
const UNI_ROUTER = '0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45';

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
  const BASE_SEPOLIA = 'https://sepolia.base.org';
  const BNB_TEST = 'https://bsc-testnet-rpc.publicnode.com';
  const NILE = 'https://nile.trongrid.io';
  const arbUsdc = token('USDC', 'arbitrum', '0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d', 'USD Coin (Arbitrum Sepolia)');
  const chains: ChainRegistry = {
    ethereum: { kind: 'evm', chain: 'ethereum', chainId: 11155111, rpcUrls: [SEPOLIA], defi: { uniswap: uniswap('0xEd1f6473345F45b75F8179591dd5bA1888cf2FB3', '0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E', '0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14') } },
    polygon: { kind: 'evm', chain: 'polygon', chainId: 80002, rpcUrls: [AMOY] },
    arbitrum: { kind: 'evm', chain: 'arbitrum', chainId: 421614, rpcUrls: [ARB_SEPOLIA], defi: { uniswap: uniswap('0x2779a0CC1c3e0E44D2542EC3e79e3864Ae93Ef0B', '0x101F443B4d1b059569D643917553c771E1b9663E', '0x980B62Da83eFf3D4576C647993b0c1D7faf17c73'), aave: { pool: '0xBfC91D59fdAA134A4ED45f7B584cAf96D7792Eff', assets: [arbUsdc] } } },
    base: { kind: 'evm', chain: 'base', chainId: 84532, rpcUrls: [BASE_SEPOLIA], defi: { uniswap: uniswap('0xC5290058841028F1614F3A6F0F5816cAd0df5E27', '0x94cC0AaC535CCDB3C01d6787D6413C739ae12bc4', '0x4200000000000000000000000000000000000006') } },
    bnb: { kind: 'evm', chain: 'bnb', chainId: 97, rpcUrls: [BNB_TEST] },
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
    arbUsdc,
    NATIVES.base,
    token('USDC', 'base', '0x036CbD53842c5426634e7929541eC2318f3dCF7e', 'USD Coin (Base Sepolia)'),
    NATIVES.bnb,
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
      base: info('base', { kind: 'evm-rpc', rpcUrl: BASE_SEPOLIA, explorerApi: 'https://base-sepolia.blockscout.com/api' }, { tx: 'https://sepolia.basescan.org/tx/', address: 'https://sepolia.basescan.org/address/' }, 84532),
      bnb: info('bnb', { kind: 'evm-rpc', rpcUrl: BNB_TEST }, { tx: 'https://testnet.bscscan.com/tx/', address: 'https://testnet.bscscan.com/address/' }, 97),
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
  const BASE = r.base ?? 'https://mainnet.base.org';
  const BNB = r.bnb ?? 'https://bsc-rpc.publicnode.com';
  const SOL = r.solana ?? 'https://solana-rpc.publicnode.com';
  const TRON = r.tron ?? 'https://api.trongrid.io';
  const ethUsdt = token('USDT', 'ethereum', '0xdAC17F958D2ee523a2206206994597C13D831ec7', 'Tether USD');
  const ethUsdc = token('USDC', 'ethereum', '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', 'USD Coin');
  const polUsdc = token('USDC', 'polygon', '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359', 'USD Coin');
  const arbUsdt = token('USDT', 'arbitrum', '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9', 'Tether USD (USD₮0)');
  const arbUsdc = token('USDC', 'arbitrum', '0xaf88d065e77c8cC2239327C5EDb3A432268e5831', 'USD Coin');
  const baseUsdc = token('USDC', 'base', '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', 'USD Coin');
  const bnbUsdt = token('USDT', 'bnb', '0x55d398326f99059fF775485246999027B3197955', 'Tether USD (BNB Chain)', 18);
  const bnbUsdc = token('USDC', 'bnb', '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d', 'USD Coin (BNB Chain)', 18);
  const chains: ChainRegistry = {
    ethereum: { kind: 'evm', chain: 'ethereum', chainId: 1, rpcUrls: [ETH], defi: { uniswap: uniswap(UNI_QUOTER, UNI_ROUTER, '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2'), aave: { pool: '0x87870Bca3F3fD6335C3F4ce8392D69350B4fA4E2', assets: [ethUsdt, ethUsdc] } } },
    polygon: { kind: 'evm', chain: 'polygon', chainId: 137, rpcUrls: [POLY], defi: { uniswap: uniswap(UNI_QUOTER, UNI_ROUTER, '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270'), aave: { pool: '0x794a61358D6845594F94dc1DB02A252b5b4814aD', assets: [polUsdc] } } },
    arbitrum: { kind: 'evm', chain: 'arbitrum', chainId: 42161, rpcUrls: [ARB], defi: { uniswap: uniswap(UNI_QUOTER, UNI_ROUTER, '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1'), aave: { pool: '0x794a61358D6845594F94dc1DB02A252b5b4814aD', assets: [arbUsdt, arbUsdc] } } },
    base: { kind: 'evm', chain: 'base', chainId: 8453, rpcUrls: [BASE], defi: { uniswap: uniswap('0x3d4e44Eb1374240CE5F1B871ab261CD16335B76a', '0x2626664c2603336E57B271c5C0b26F421741e481', '0x4200000000000000000000000000000000000006'), aave: { pool: '0xA238Dd80C259a72e81d7e4664a9801593F98d1c5', assets: [baseUsdc] } } },
    bnb: { kind: 'evm', chain: 'bnb', chainId: 56, rpcUrls: [BNB], defi: { uniswap: uniswap('0x78D78E420Da98ad378D7799bE8f4AF69033EB077', '0xB971eF87ede563556b2ED4b1C0b0019111Dd85d2', '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c'), aave: { pool: '0x6807dc923806fE8Fd134338EABCA509979a7e0cB', assets: [bnbUsdt, bnbUsdc] } } },
    solana: { kind: 'solana', chain: 'solana', rpcUrls: [SOL] },
    tron: { kind: 'tron', chain: 'tron', fullNodeUrl: TRON, transferMaxFee: 50_000_000 }
  };
  if (opts.btcElectrumWs) chains.bitcoin = { kind: 'btc', chain: 'bitcoin', network: 'bitcoin', electrumWsUrl: opts.btcElectrumWs };
  const assets: Asset[] = [
    ...(opts.btcElectrumWs ? [NATIVES.bitcoin] : []),
    NATIVES.ethereum,
    ethUsdt,
    ethUsdc,
    NATIVES.polygon,
    token('USDT', 'polygon', '0xc2132D05D31c914a87C6611C10748AEb04B58e8F', 'Tether USD'),
    polUsdc,
    NATIVES.arbitrum,
    arbUsdt,
    arbUsdc,
    NATIVES.base,
    baseUsdc,
    NATIVES.bnb,
    bnbUsdt,
    bnbUsdc,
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
      base: info('base', { kind: 'evm-rpc', rpcUrl: BASE, explorerApi: 'https://base.blockscout.com/api' }, { tx: 'https://basescan.org/tx/', address: 'https://basescan.org/address/' }, 8453),
      bnb: info('bnb', { kind: 'evm-rpc', rpcUrl: BNB }, { tx: 'https://bscscan.com/tx/', address: 'https://bscscan.com/address/' }, 56),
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

/** Chains of this network where the wallet can swap or earn. */
export const swapChains = (n: NetworkDef) => evmWith(n, 'uniswap');
export const earnChains = (n: NetworkDef) => evmWith(n, 'aave');
function evmWith(n: NetworkDef, what: 'uniswap' | 'aave'): ChainId[] {
  return Object.values(n.chains).filter((c) => c?.kind === 'evm' && c.defi?.[what]).map((c) => c!.chain);
}
