/**
 * Banking (sandbox): the operations, compliance and support API (`/api/v1/banking/ops`). Amounts are decimal strings;
 * nothing here converts money to floating point. The API checks the banking.* permissions on every call.
 */

const enc = encodeURIComponent;
const json = (method: string, body?: unknown): RequestInit => ({ method, body: JSON.stringify(body ?? {}) });
type Req = <T>(path: string, init?: RequestInit) => Promise<T>;


export interface BankSandbox {
  mode: string;
  simulated: boolean;
  notice: string;
}

export interface BankMembership {
  customerId: string;
  reference: string;
  type: string;
  displayName: string;
  status: string;
  verificationStatus: string;
  role: string;
}

export interface BankCustomer {
  id: string;
  reference: string;
  type: "personal" | "business";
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

export interface BankBalance {
  ledger: string;
  available: string;
  held: string;
}

export interface BankAccount {
  id: string;
  number: string;
  name: string;
  currency: string;
  kind: string;
  status: string;
  balance: BankBalance;
  createdAtUtc: string;
}

export interface BankTotal {
  currency: string;
  available: string;
}

export interface BankActivity {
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

export interface BankOverview {
  customer: BankCustomer;
  accounts: BankAccount[];
  totals: BankTotal[];
  recent: BankActivity[];
  pendingApprovals: number;
  unreadNotifications: number;
  sandbox: BankSandbox;
}

export interface BankPage<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface BankStatement {
  account: BankAccount;
  from: string;
  to: string;
  openingBalance: string;
  closingBalance: string;
  totalIn: string;
  totalOut: string;
  lines: BankActivity[];
  truncated: boolean;
}

export interface BankMember {
  id: string;
  userId: string;
  email: string;
  name: string;
  role: string;
  status: string;
  createdAtUtc: string;
}

export interface BankBeneficiary {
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

export interface BankQuote {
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

export interface BankTransferEvent {
  fromStatus: string;
  toStatus: string;
  reason: string | null;
  actorType: string;
  atUtc: string;
}

export interface BankTransfer {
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
  history: BankTransferEvent[];
}

export interface BankCard {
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

export interface BankCardAuthorization {
  holdId: string;
  status: string;
  declineReason: string | null;
  amount: string;
  currency: string;
}

export interface BankNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  read: boolean;
  createdAtUtc: string;
}

export interface BankCase {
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

export interface BankRiskResult {
  score: number;
  rating: string;
  reasons: string[];
}

export interface BankOpsCustomer {
  customer: BankCustomer;
  accounts: BankAccount[];
  members: BankMember[];
  cases: BankCase[];
  risk: BankRiskResult;
}

export interface BankReconciliationIssue {
  check: string;
  severity: string;
  subject: string;
  detail: string;
}

export interface BankReconciliation {
  ranAtUtc: string;
  accountsChecked: number;
  transactionsChecked: number;
  transfersChecked: number;
  railRecordsChecked: number;
  balanced: boolean;
  issues: BankReconciliationIssue[];
  customerFundsByCurrency: BankTotal[];
}

export interface BankOpsSummary {
  customers: number;
  activeCustomers: number;
  pendingVerification: number;
  openCases: number;
  highSeverityCases: number;
  transfersInReview: number;
  transfersProcessing: number;
  customerFunds: BankTotal[];
  sandbox: BankSandbox;
}


export interface BankOpsQuery { search?: string; status?: string; type?: string; account?: string; page?: number; pageSize?: number }

function query(q: BankOpsQuery = {}): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}

export class BankingOpsApi {
  constructor(private readonly request: Req) {}

  summary() { return this.request<BankOpsSummary>("/api/v1/banking/ops/summary"); }
  customers(q: BankOpsQuery = {}) { return this.request<BankPage<BankCustomer>>(`/api/v1/banking/ops/customers${query(q)}`); }
  customer(reference: string) { return this.request<BankOpsCustomer>(`/api/v1/banking/ops/customers/${enc(reference)}`); }
  setCustomerStatus(reference: string, body: { status?: string; riskRating?: string; reason: string }) {
    return this.request<BankCustomer>(`/api/v1/banking/ops/customers/${enc(reference)}/status`, json("POST", body));
  }
  rescreen(reference: string) { return this.request<BankCase | null>(`/api/v1/banking/ops/customers/${enc(reference)}/rescreen`, json("POST")); }
  setAccountStatus(id: string, body: { status: "active" | "frozen"; reason: string }) {
    return this.request<BankAccount>(`/api/v1/banking/ops/accounts/${enc(id)}/status`, json("POST", body));
  }

  cases(q: BankOpsQuery = {}) { return this.request<BankPage<BankCase>>(`/api/v1/banking/ops/cases${query(q)}`); }
  case(id: string) { return this.request<BankCase>(`/api/v1/banking/ops/cases/${enc(id)}`); }
  updateCase(id: string, body: { status?: "in_review" | "escalated"; assignToMe?: boolean; note?: string }) {
    return this.request<BankCase>(`/api/v1/banking/ops/cases/${enc(id)}`, json("PATCH", body));
  }
  decideCase(id: string, body: { outcome: string; note: string }) {
    return this.request<BankCase>(`/api/v1/banking/ops/cases/${enc(id)}/decide`, json("POST", body));
  }

  transfers(q: BankOpsQuery = {}) { return this.request<BankPage<BankTransfer>>(`/api/v1/banking/ops/transfers${query(q)}`); }
  transfer(id: string) { return this.request<BankTransfer>(`/api/v1/banking/ops/transfers/${enc(id)}`); }
  /** Sandbox: what the payment rail reported for an external payment. */
  railOutcome(id: string, body: { outcome: "completed" | "failed" | "returned"; reason?: string }) {
    return this.request<BankTransfer>(`/api/v1/banking/ops/transfers/${enc(id)}/rail-outcome`, json("POST", body));
  }
  captureCardHold(id: string) { return this.request<void>(`/api/v1/banking/ops/card-holds/${enc(id)}/capture`, json("POST")); }
  releaseCardHold(id: string) { return this.request<void>(`/api/v1/banking/ops/card-holds/${enc(id)}/release`, json("POST")); }

  /** Sandbox: simulated money in, as a ledger transaction. The key makes a retry return the first posting. */
  fund(body: { accountNumber: string; amount: string; description?: string; idempotencyKey: string }) {
    return this.request<BankActivity>("/api/v1/banking/ops/sandbox/fund", { ...json("POST", body), headers: { "Idempotency-Key": body.idempotencyKey } });
  }
  systemAccounts() { return this.request<BankAccount[]>("/api/v1/banking/ops/ledger/system-accounts"); }
  postings(q: BankOpsQuery = {}) { return this.request<BankPage<BankActivity>>(`/api/v1/banking/ops/ledger/postings${query(q)}`); }
  reconcile() { return this.request<BankReconciliation>("/api/v1/banking/ops/ledger/reconcile", json("POST")); }
}
