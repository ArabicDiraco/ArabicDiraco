import { browser } from '$app/environment';
import { env } from '$env/dynamic/public';

export interface WalletSession {
  address: string;
  chainId?: number;
  connector: 'walletconnect' | 'injected';
}

const SESSION_KEY = 'crypterchat_wallet_session';
// Public WalletConnect v2 Project ID from github.com/crypterchat/WebApp
const DEFAULT_WC_PROJECT_ID = '3a8170812b534d0ff9d794f19a901d64';

let providerInstance: any = null;

export function formatShortAddress(address: string): string {
  if (!address || address.length < 10) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export function getSavedWalletSession(): WalletSession | null {
  if (!browser) return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as WalletSession;
  } catch {
    return null;
  }
}

export function saveWalletSessionLocal(session: WalletSession) {
  if (!browser) return;
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  window.dispatchEvent(new CustomEvent('wallet_session_change', { detail: session }));
}

async function syncWalletSessionServer(session: WalletSession): Promise<void> {
  const res = await fetch('/api/wallet/session', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(session)
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || 'Could not establish wallet session.');
  }
}

export async function disconnectWallet(): Promise<void> {
  if (browser) {
    localStorage.removeItem(SESSION_KEY);
    if (providerInstance) {
      try {
        await providerInstance.disconnect?.();
      } catch {
        // ignore provider disconnect error
      }
      providerInstance = null;
    }
    window.dispatchEvent(new CustomEvent('wallet_session_change', { detail: null }));
    await fetch('/api/wallet/session', { method: 'DELETE' }).catch(() => {});
  }
}

export function hasInjectedWallet(): boolean {
  if (!browser) return false;
  return Boolean((window as unknown as { ethereum?: unknown }).ethereum);
}

export async function getWalletConnectProvider() {
  if (!browser) return null;
  if (providerInstance) return providerInstance;

  const { EthereumProvider } = await import('@walletconnect/ethereum-provider');
  const projectId =
    (env.PUBLIC_WALLETCONNECT_PROJECT_ID || '').trim() || DEFAULT_WC_PROJECT_ID;

  providerInstance = await EthereumProvider.init({
    projectId,
    chains: [1],
    optionalChains: [137, 42161, 8453, 10],
    showQrModal: true,
    metadata: {
      name: 'CrypterChat',
      description: 'Encrypted messaging platform & Developer API',
      url: window.location.origin,
      icons: [`${window.location.origin}/CRYPTERCHAT_logo.svg`]
    }
  });

  providerInstance.on('disconnect', () => {
    localStorage.removeItem(SESSION_KEY);
    providerInstance = null;
    window.dispatchEvent(new CustomEvent('wallet_session_change', { detail: null }));
  });

  return providerInstance;
}

export async function connectWalletConnect(): Promise<string> {
  const provider = await getWalletConnectProvider();
  if (!provider) throw new Error('Could not initialize WalletConnect.');

  if (provider.connected && provider.accounts && provider.accounts.length > 0) {
    const address = String(provider.accounts[0]);
    const session: WalletSession = {
      address,
      chainId: provider.chainId,
      connector: 'walletconnect'
    };
    await syncWalletSessionServer(session);
    saveWalletSessionLocal(session);
    return address;
  }

  try {
    if (provider.connected) {
      await provider.disconnect();
    }
  } catch {
    // ignore stale session reset
  }

  try {
    await provider.connect();
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : typeof err === 'string' ? err : '';
    const isCancelled =
      !err ||
      (typeof err === 'object' && Object.keys(err as object).length === 0) ||
      /reset|closed|rejected|user closed|cancelled/i.test(msg);
    if (isCancelled) {
      return '';
    }
    throw err;
  }

  const accounts: string[] = provider.accounts || [];
  if (!accounts.length) return '';

  const address = String(accounts[0]);
  const session: WalletSession = {
    address,
    chainId: provider.chainId,
    connector: 'walletconnect'
  };
  await syncWalletSessionServer(session);
  saveWalletSessionLocal(session);
  return address;
}

export async function connectInjectedWallet(): Promise<string> {
  if (!browser) return '';
  const eth = (window as unknown as {
    ethereum?: { request: (args: { method: string }) => Promise<unknown> };
  }).ethereum;
  if (!eth) {
    throw new Error('No browser wallet detected (MetaMask, Rabby, or Coinbase Wallet).');
  }

  const accounts = (await eth.request({ method: 'eth_requestAccounts' })) as string[];
  if (!Array.isArray(accounts) || accounts.length === 0) {
    throw new Error('No wallet account was approved.');
  }

  let chainId: number | undefined;
  try {
    const hexChain = (await eth.request({ method: 'eth_chainId' })) as string;
    if (typeof hexChain === 'string') chainId = parseInt(hexChain, 16);
  } catch {
    // optional
  }

  const address = String(accounts[0]);
  const session: WalletSession = { address, chainId, connector: 'injected' };
  await syncWalletSessionServer(session);
  saveWalletSessionLocal(session);
  return address;
}
