/**
 * Banking types and helpers shared by the server and the pages (no secrets here). Amounts come from the backend as
 * decimal text in the currency's decimals ("1250.50", "0.00995000"); they are shown as they are, never as floats.
 */

export const MONEY = ['AED', 'EUR', 'USD', 'GBP'] as const;
export const CRYPTO = ['USDC', 'BTC', 'ETH'] as const;
export const ASSETS = [...MONEY, ...CRYPTO] as const;
export type Asset = (typeof ASSETS)[number];

export const ASSET_NAMES: Record<string, string> = {
  AED: 'UAE dirham', EUR: 'Euro', USD: 'US dollar', GBP: 'British pound',
  USDC: 'USD Coin', BTC: 'Bitcoin', ETH: 'Ether'
};

/** Networks each crypto asset moves on, the first is the default. */
export const NETWORKS: Record<string, string[]> = { USDC: ['ethereum', 'solana'], BTC: ['bitcoin'], ETH: ['ethereum'] };
export const NETWORK_NAMES: Record<string, string> = { ethereum: 'Ethereum', solana: 'Solana', bitcoin: 'Bitcoin' };

export const isCrypto = (currency: string) => (CRYPTO as readonly string[]).includes(currency);

export interface BankMembership { customerId: string; reference: string; type: string; displayName: string; status: string; verificationStatus: string; role: string }
export interface BankCustomer { id: string; reference: string; type: string; displayName: string; legalName: string; email: string; phone: string | null; countryCode: string; registrationNumber: string | null; dualApprovalThreshold: string | null; status: string; verificationStatus: string; isSynthetic: boolean; myRole: string }
export interface BankBalance { ledger: string; available: string; held: string; availableMinor: number }
export interface BankAccount { id: string; number: string; name: string; currency: string; kind: string; status: string; balance: BankBalance; createdAtUtc: string }
export interface BankActivity { postingId: string; transactionId: string; transactionReference: string; kind: string; description: string; amount: string; amountMinor: number; currency: string; balanceAfter: string; accountId: string; accountNumber: string; postedAtUtc: string; transferId: string | null; cardId: string | null }
export interface BankOverview { customer: BankCustomer; accounts: BankAccount[]; totals: { currency: string; available: string }[]; recent: BankActivity[]; pendingApprovals: number; unreadNotifications: number; sandbox: { mode: string; simulated: boolean } }
export interface BankReceive { accountId: string; accountNumber: string; currency: string; isCrypto: boolean; addresses: { network: string; address: string; sandbox: boolean }[]; note: string }
export interface BankBeneficiary { id: string; name: string; type: string; accountNumber: string | null; iban: string | null; bic: string | null; bankName: string | null; currency: string; screeningStatus: string }
export interface BankQuote { id: string; sellCurrency: string; buyCurrency: string; sellAmount: string; buyAmount: string; customerRate: string; spreadBasisPoints: number; expiresAtUtc: string }
export interface BankTransfer { id: string; reference: string; type: string; fromAccountNumber: string; toAccountNumber: string | null; beneficiaryName: string | null; amount: string; currency: string; creditAmount: string; creditCurrency: string; fxRate: string | null; fee: string; description: string | null; status: string; statusReason: string | null; rail: string | null; providerReference: string | null; createdAtUtc: string; completedAtUtc: string | null; cryptoNetwork: string | null; cryptoAddress: string | null }
export interface BankStatement { account: BankAccount; from: string; to: string; openingBalance: string; closingBalance: string; totalIn: string; totalOut: string; lines: BankActivity[]; truncated: boolean }
export interface BankCard {
  id: string; accountId: string; accountNumber: string; holderName: string; form: string; brand: string; last4: string; expiry: string; status: string;
  dailyLimit: string | null; monthlyLimit: string | null; onlinePayments: boolean; contactless: boolean; currency: string;
  /** The look its holder made (src/lib/card.ts). Without it the card is white. */
  design?: string | null;
}
export interface BankPage<T> { items: T[]; total: number; page: number; pageSize: number }

/** "1250.50" → "1,250.50"; crypto keeps its decimals but drops trailing zeros after the second ("0.00995000" → "0.00995"). */
export function amountText(value: string, currency: string): string {
  const negative = value.startsWith('-');
  let [whole, frac = ''] = value.replace('-', '').split('.');
  whole = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  if (isCrypto(currency)) frac = frac.replace(/0+$/, '').padEnd(2, '0');
  return (negative ? '−' : '') + whole + (frac ? '.' + frac : '');
}

export const money = (value: string, currency: string) => `${amountText(value, currency)} ${currency}`;

/** A long address shortened for lists: 0x5290…9EE7. */
export const shortAddress = (a: string | null | undefined) => (!a ? '' : a.length <= 16 ? a : `${a.slice(0, 8)}…${a.slice(-6)}`);

export function activityLabel(kind: string): string {
  return ({ funding: 'Test money', transfer: 'Transfer', fx: 'Exchange', external_out: 'Bank payment', external_return: 'Returned payment',
    card: 'Card payment', reversal: 'Reversal', crypto_out: 'Crypto sent', crypto_in: 'Crypto received', link_payment: 'Payment received' } as Record<string, string>)[kind] ?? kind;
}

export function dateTime(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }).format(new Date(iso)) + ' UTC';
}

export interface BankMember { id: string; userId: string; email: string; name: string; role: string; status: string; createdAtUtc: string }
export interface BankPaymentLink { id: string; code: string; title: string; description: string | null; amount: string | null; currency: string; accountId: string; accountNumber: string; reusable: boolean; acceptCard: boolean; acceptCrypto: boolean; status: string; paymentCount: number; paid: string; expiresAtUtc: string | null; createdAtUtc: string }
export interface BankLinkPayment { id: string; reference: string; linkId: string; linkTitle: string; amount: string; fee: string; net: string; currency: string; method: string; cryptoAsset: string | null; cryptoAmount: string | null; cryptoNetwork: string | null; providerReference: string | null; payerName: string; payerEmail: string | null; createdAtUtc: string; provider?: string; providerStatus?: string | null; refunded?: string | null; refundReference?: string | null; refundedAtUtc?: string | null }
export interface BankSales { totals: { currency: string; today: string; week: string; month: string; countMonth: number; netMonth: string }[]; days: { date: string; currency: string; amount: string; count: number }[]; recent: BankLinkPayment[]; activeLinks: number }
export interface PublicLink { code: string; title: string; description: string | null; businessName: string; amount: string | null; currency: string; reusable: boolean; acceptCard: boolean; acceptCrypto: boolean; status: string; crypto: { asset: string; networks: string[]; amount: string | null }[]; sandbox: boolean }
export interface LinkReceipt { reference: string; linkCode: string; title: string; businessName: string; amount: string; currency: string; method: string; cryptoAsset: string | null; cryptoAmount: string | null; cryptoNetwork: string | null; providerReference: string | null; payerName: string; createdAtUtc: string; sandbox: boolean }

/** Roles of people on a business account, and what each may do. */
export const ROLES: Record<string, string> = {
  owner: 'Everything, including adding owners',
  admin: 'Everything except adding owners',
  approver: 'Approves payments made by others, and refunds sales',
  initiator: 'Makes payments and payment links',
  viewer: 'Sees balances and sales only'
};

/** Countries offered when opening an account (residence, or where a business is registered). */
export const COUNTRIES: [string, string][] = [
  ['AE', 'United Arab Emirates'], ['SA', 'Saudi Arabia'], ['QA', 'Qatar'], ['KW', 'Kuwait'], ['BH', 'Bahrain'], ['OM', 'Oman'],
  ['EG', 'Egypt'], ['JO', 'Jordan'], ['MA', 'Morocco'], ['NL', 'Netherlands'], ['GB', 'United Kingdom'], ['DE', 'Germany'],
  ['FR', 'France'], ['BE', 'Belgium'], ['US', 'United States']
];
