/**
 * The wallet's history provider: picks the independent adapter for each chain of a network.
 * These read public chain data only (addresses, never keys) and are separate from WDK, so a
 * history source can be swapped (own indexer, another explorer) without touching signing.
 */
import type { ActivityItem, ChainId } from '$lib/wallet-core/src/index.js';
import type { NetworkDef } from './networks';
import { evmNativeHistory, evmTokenHistory } from './history/evm';
import { solanaHistory } from './history/solana';
import { tronGridHistory, tronLogHistory } from './history/tron';
import { electrumHistory } from './history/electrum';

export function createHistoryProvider(net: NetworkDef) {
  return {
    async getTransactionHistory(chain: ChainId, address: string, tokenAddress?: string): Promise<readonly ActivityItem[]> {
      const info = net.info[chain];
      const asset = net.assets.find((a) => a.chain === chain && a.token === tokenAddress) ?? (tokenAddress ? undefined : info?.native);
      if (!info || !asset) return [];
      const src = info.history;
      switch (src.kind) {
        case 'evm-rpc':
          if (asset.token) return evmTokenHistory(src.rpcUrl, asset, address, { fromGenesis: net.mode === 'local' });
          return src.explorerApi ? evmNativeHistory(src.explorerApi, asset, address) : [];
        case 'solana-rpc':
          return solanaHistory(src.rpcUrl, asset, address);
        case 'tron':
          if (src.tronGridApi) return tronGridHistory(src.tronGridApi, src.fullNodeUrl, asset, address);
          return src.jsonRpcUrl ? tronLogHistory(src.jsonRpcUrl, asset, address) : [];
        case 'electrum':
          return electrumHistory(src.wsUrl, asset, address);
      }
    }
  };
}
