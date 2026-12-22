/** Plain words for what went wrong in the wallet. Errors cross the worker by name (see worker-protocol.ts). */
import type { ChainId } from '$lib/wallet-core/src/index.js';
import { chainLabel } from './networks';
import { AmountError, RecipientError } from './payment';

export function walletError(e: unknown, chain: ChainId): string {
  if (e instanceof AmountError || e instanceof RecipientError) return e.message;
  switch (e instanceof Error ? e.name : '') {
    case 'InsufficientFundsError':
      return 'Not enough funds for this amount plus the network fee.';
    case 'NetworkUnavailableError':
      return `${chainLabel(chain)} could not be reached. Check your history before you try again.`;
    case 'FeeLimitError':
      return 'The network fee is above this wallet’s safety limit. Nothing was sent.';
    case 'WalletLockedError':
      return 'The wallet locked. Unlock it and try again.';
    case 'NoSwapRouteError':
      return 'There is no market for this pair and amount on this network. Nothing was sent.';
    case 'PriceMovedError':
      return 'The price changed before the swap was signed. Nothing was sent. Check the new price and try again.';
    case 'ApprovalNeededError':
      return 'This token has to be allowed first. Nothing was sent.';
    case 'TransactionFailedError':
      return 'The network ran the transaction but it failed. Your tokens did not move; only the network fee was spent.';
    default:
      return 'The network refused this transaction. Nothing was sent.';
  }
}
