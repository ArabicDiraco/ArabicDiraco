// Shapes of the banking API (src/ArabicDiraco.Application/Banking/BankingDtos.cs), camelCased as the API sends them.
// Amounts are decimal strings; *Minor fields are integers in minor units.

export interface Sandbox {
  mode: string;
  simulated: boolean;
  notice: string;
}

export interface Membership {
  customerId: string;
  reference: string;
  type: string;
  displayName: string;
  status: string;
  verificationStatus: string;
  role: string;
}

export interface Customer {
  id: string;
  reference: string;
  type: 'personal' | 'business';
  displayName: string;
  legalName: string;
  email: string;
  phone: string | null;
  countryCode: string;
  dateOfBirth: string | null;
  registrationNumber: string | null;
  status: string;
  verificationStatus: string;
  riskRating: string;
  riskScore: number;
  dualApprovalThreshold: string | null;
  isSynthetic: boolean;
  myRole: string;
  createdAtUtc: string;
}

export interface Balance {
  ledger: string;
  available: string;
  held: string;
}

export interface Account {
  id: string;
  number: string;
  name: string;
  currency: string;
  kind: string;
  status: string;
  balance: Balance;
  createdAtUtc: string;
}

export interface Total {
  currency: string;
  available: string;
}

export interface Activity {
  postingId: string;
  transactionId: string;
  transactionReference: string;
  kind: string;
  description: string;
  amount: string;
  currency: string;
  balanceAfter: string;
  accountId: string;
  accountNumber: string;
  postedAtUtc: string;
  transferId: string | null;
  cardId: string | null;
}

export interface Overview {
  customer: Customer;
  accounts: Account[];
  totals: Total[];
  recent: Activity[];
  pendingApprovals: number;
  unreadNotifications: number;
  sandbox: Sandbox;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface Statement {
  account: Account;
  from: string;
  to: string;
  openingBalance: string;
  closingBalance: string;
  totalIn: string;
  totalOut: string;
  lines: Activity[];
  truncated: boolean;
}

export interface Member {
  id: string;
  userId: string;
  email: string;
  name: string;
  role: string;
  status: string;
  createdAtUtc: string;
}

export interface Beneficiary {
  id: string;
  name: string;
  type: string;
  accountNumber: string | null;
  iban: string | null;
  bic: string | null;
  bankName: string | null;
  countryCode: string;
  currency: string;
  screeningStatus: string;
  createdAtUtc: string;
}

export interface Quote {
  id: string;
  sellCurrency: string;
  buyCurrency: string;
  sellAmount: string;
  buyAmount: string;
  midRate: string;
  customerRate: string;
  spreadBasisPoints: number;
  fee: string;
  expiresAtUtc: string;
  provider: string;
}

export interface TransferEvent {
  fromStatus: string;
  toStatus: string;
  reason: string | null;
  actorType: string;
  atUtc: string;
}

export interface Transfer {
  id: string;
  reference: string;
  customerId: string;
  type: string;
  fromAccountId: string;
  fromAccountNumber: string;
  toAccountNumber: string | null;
  beneficiaryName: string | null;
  amount: string;
  currency: string;
  creditAmount: string;
  creditCurrency: string;
  fxRate: string | null;
  fee: string;
  description: string | null;
  status: string;
  statusReason: string | null;
  rail: string | null;
  providerReference: string | null;
  transactionId: string | null;
  needsMyApproval: boolean;
  canCancel: boolean;
  createdAtUtc: string;
  completedAtUtc: string | null;
  history: TransferEvent[];
}

export interface Card {
  id: string;
  accountId: string;
  accountNumber: string;
  holderName: string;
  form: string;
  brand: string;
  last4: string;
  expiry: string;
  status: string;
  dailyLimit: string | null;
  monthlyLimit: string | null;
  onlinePayments: boolean;
  contactless: boolean;
  currency: string;
  createdAtUtc: string;
}

export interface CardAuthorization {
  holdId: string;
  status: string;
  declineReason: string | null;
  amount: string;
  currency: string;
}

export interface Notification {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  read: boolean;
  createdAtUtc: string;
}

export interface Case {
  id: string;
  reference: string;
  customerId: string;
  customerReference: string;
  customerName: string;
  transferId: string | null;
  transferReference: string | null;
  type: string;
  status: string;
  severity: string;
  reason: string;
  evidence: string | null;
  provider: string | null;
  providerReference: string | null;
  assignedToUserId: string | null;
  outcome: string | null;
  decisionNote: string | null;
  decidedByUserId: string | null;
  decidedAtUtc: string | null;
  allowedOutcomes: string[];
  createdAtUtc: string;
}

export interface RiskResult {
  score: number;
  rating: string;
  reasons: string[];
}

export interface OpsCustomer {
  customer: Customer;
  accounts: Account[];
  members: Member[];
  cases: Case[];
  risk: RiskResult;
}

export interface ReconciliationIssue {
  check: string;
  severity: string;
  subject: string;
  detail: string;
}

export interface Reconciliation {
  ranAtUtc: string;
  accountsChecked: number;
  transactionsChecked: number;
  transfersChecked: number;
  railRecordsChecked: number;
  balanced: boolean;
  issues: ReconciliationIssue[];
  customerFundsByCurrency: Total[];
}

export interface OpsSummary {
  customers: number;
  activeCustomers: number;
  pendingVerification: number;
  openCases: number;
  highSeverityCases: number;
  transfersInReview: number;
  transfersProcessing: number;
  customerFunds: Total[];
  sandbox: Sandbox;
}

export const CURRENCIES = ['AED', 'EUR', 'USD', 'GBP'] as const;
