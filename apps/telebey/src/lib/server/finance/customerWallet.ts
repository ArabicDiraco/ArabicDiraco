import { getLedgerAccountBalance, listRecentJournals, postDoubleEntryJournal } from './doubleEntryLedger';
import { formatCurrencyMinor, normalizeCurrency, type SupportedCurrency } from './multiCurrency';

/**
 * Telebey Customer Prepaid Service Wallet (Next Level 07 — Section 4).
 *
 * Strictly backed by the immutable double-entry ledger (`LIABILITY:CUSTOMER_WALLET:<userId>`).
 * Regulatory Notice: Closed-loop prepaid telecom service balance ONLY — NOT a regulated bank
 * deposit or e-money account. Requires legal/regulatory sign-off prior to open-loop stored value.
 */

export function walletAccountCode(userId: string): string {
  return `LIABILITY:CUSTOMER_WALLET:${userId}`;
}

export async function getCustomerWalletStatement(userId: string, currencyInput: string = 'SAR') {
  const currency = normalizeCurrency(currencyInput);
  const acct = walletAccountCode(userId);
  const [bal, journals] = await Promise.all([
    getLedgerAccountBalance(acct, currency, 'credit'),
    listRecentJournals({ accountCode: acct, limit: 30 })
  ]);

  return {
    userId,
    currency,
    balanceMinor: bal.balanceMinor,
    formattedBalance: formatCurrencyMinor(bal.balanceMinor, currency),
    entriesCount: bal.entries,
    classification: 'closed_loop_prepaid_telecom_balance',
    isRegulatedBankDeposit: false,
    storedValueRegulatoryReviewRequired: true,
    statement: journals
      .filter((j) => j.currency === currency)
      .map((j) => {
        const walletLine = j.lines.find((l) => l.accountCode === acct);
        const signedMinor = (walletLine?.creditMinor ?? 0) - (walletLine?.debitMinor ?? 0);
        return {
          journalId: j.id,
          referenceId: j.referenceId,
          referenceType: j.referenceType,
          signedAmountMinor: signedMinor,
          currency: j.currency,
          description: j.description,
          createdAt: j.createdAt
        };
      })
  };
}

export async function fundCustomerWallet(input: {
  userId: string;
  amountMinor: number;
  currency: SupportedCurrency | string;
  referenceId: string;
  gatewayCode?: string;
  actor: string;
}) {
  const currency = normalizeCurrency(input.currency);
  const amount = Math.floor(input.amountMinor);
  if (amount <= 0) throw new Error('Wallet funding amountMinor must be positive.');

  const journal = await postDoubleEntryJournal({
    referenceId: input.referenceId,
    referenceType: 'wallet_funding',
    currency,
    description: `Prepaid service balance funding via ${input.gatewayCode ?? 'stripe'}`,
    actor: input.actor,
    lines: [
      { accountCode: `ASSET:GATEWAY_CLEARING:${(input.gatewayCode ?? 'stripe').toUpperCase()}`, accountType: 'ASSET', debitMinor: amount, creditMinor: 0 },
      { accountCode: walletAccountCode(input.userId), accountType: 'LIABILITY', debitMinor: 0, creditMinor: amount }
    ]
  });

  const statement = await getCustomerWalletStatement(input.userId, currency);
  return { journal, wallet: statement };
}

export async function deductCustomerWallet(input: {
  userId: string;
  amountMinor: number;
  currency: SupportedCurrency | string;
  referenceId: string;
  description?: string;
  actor: string;
}) {
  const currency = normalizeCurrency(input.currency);
  const amount = Math.floor(input.amountMinor);
  if (amount <= 0) throw new Error('Wallet deduction amountMinor must be positive.');

  const current = await getLedgerAccountBalance(walletAccountCode(input.userId), currency, 'credit');
  if (current.balanceMinor < amount) {
    throw new Error(`Insufficient prepaid service balance: available ${formatCurrencyMinor(current.balanceMinor, currency)}, required ${formatCurrencyMinor(amount, currency)}.`);
  }

  const journal = await postDoubleEntryJournal({
    referenceId: input.referenceId,
    referenceType: 'wallet_payment',
    currency,
    description: input.description ?? 'Telecom service payment from prepaid balance',
    actor: input.actor,
    lines: [
      { accountCode: walletAccountCode(input.userId), accountType: 'LIABILITY', debitMinor: amount, creditMinor: 0 },
      { accountCode: 'REVENUE:TELECOM_SERVICES', accountType: 'REVENUE', debitMinor: 0, creditMinor: amount }
    ]
  });

  const statement = await getCustomerWalletStatement(input.userId, currency);
  return { journal, wallet: statement };
}

export async function creditCustomerWalletRefund(input: {
  userId: string;
  amountMinor: number;
  currency: SupportedCurrency | string;
  referenceId: string;
  reason?: string;
  actor: string;
}) {
  const currency = normalizeCurrency(input.currency);
  const amount = Math.floor(input.amountMinor);
  if (amount <= 0) throw new Error('Refund credit amountMinor must be positive.');

  const journal = await postDoubleEntryJournal({
    referenceId: input.referenceId,
    referenceType: 'wallet_refund_credit',
    currency,
    description: input.reason ?? 'Approved service refund credit to prepaid balance',
    actor: input.actor,
    lines: [
      { accountCode: 'EXPENSE:REFUNDS_AND_CREDITS', accountType: 'EXPENSE', debitMinor: amount, creditMinor: 0 },
      { accountCode: walletAccountCode(input.userId), accountType: 'LIABILITY', debitMinor: 0, creditMinor: amount }
    ]
  });

  const statement = await getCustomerWalletStatement(input.userId, currency);
  return { journal, wallet: statement };
}
