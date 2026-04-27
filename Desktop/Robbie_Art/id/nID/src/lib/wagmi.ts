// ─────────────────────────────────────────────────────────────────────────────
// Reown AppKit (WalletConnect) — wagmi config
// ─────────────────────────────────────────────────────────────────────────────

import { cookieStorage, createStorage, http } from 'wagmi';
import { mainnet, polygon, arbitrum, base } from '@reown/appkit/networks';
import { WagmiAdapter } from '@reown/appkit-adapter-wagmi';

export const projectId = 'a8e665428b30e5392a4b0a61dcee9d6b';

if (!projectId) {
  throw new Error('[neuriy/wallet] WalletConnect Project ID is not set.');
}

export const networks = [mainnet, polygon, arbitrum, base];

export const wagmiAdapter = new WagmiAdapter({
  storage: createStorage({ storage: cookieStorage }),
  ssr: true,
  projectId,
  networks,
});

export const wagmiConfig = wagmiAdapter.wagmiConfig;
