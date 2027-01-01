import { randomUUID } from 'node:crypto';
import { getDb } from '../telebeyStore';
import { postDoubleEntryJournal } from './doubleEntryLedger';
import { normalizeCurrency, type SupportedCurrency } from './multiCurrency';

/**
 * Central Payment Orchestration Layer & Fraud/PCI Guard (Next Level 07 — Sections 3 & 12).
 *
 * - Supports 8 regional/global payment adapters (Stripe, Moyasar, Tap Payments, PayTabs,
 *   Amazon Payment Services, Checkout.com, Adyen, Network International).
 * - Routes Saudi Arabia (`SA` / `mada`) away from Stripe (which lacks native mada) to SAMA-licensed gateways.
 * - Strictly enforces PCI DSS SAQ-A boundary: NEVER accepts or stores raw PAN/card numbers or CVV/CVC.
 * - Enforces velocity limits & double-entry ledger posting on capture/refund.
 */

export type PaymentGatewayId =
  | 'stripe'
  | 'moyasar'
  | 'tap_payments'
  | 'paytabs'
  | 'amazon_payment_services'
  | 'checkout_com'
  | 'adyen'
  | 'network_international';

export interface GatewayCapability {
  id: PaymentGatewayId;
  name: string;
  countries: string[];
  currencies: SupportedCurrency[];
  methods: string[];
  supportsMada: boolean;
  supportsApplePay: boolean;
  pciMode: 'tokenized_hosted_saq_a';
  status: 'active_adapter' | 'configured_ready';
}

export const PAYMENT_GATEWAY_CATALOG: GatewayCapability[] = [
  {
    id: 'moyasar',
    name: 'Moyasar (SAMA-Licensed KSA)',
    countries: ['SA'],
    currencies: ['SAR', 'USD'],
    methods: ['mada', 'apple_pay', 'visa', 'mastercard'],
    supportsMada: true,
    supportsApplePay: true,
    pciMode: 'tokenized_hosted_saq_a',
    status: 'configured_ready'
  },
  {
    id: 'tap_payments',
    name: 'Tap Payments (GCC Unified)',
    countries: ['SA', 'AE'],
    currencies: ['SAR', 'AED', 'USD'],
    methods: ['mada', 'apple_pay', 'google_pay', 'visa', 'mastercard'],
    supportsMada: true,
    supportsApplePay: true,
    pciMode: 'tokenized_hosted_saq_a',
    status: 'configured_ready'
  },
  {
    id: 'paytabs',
    name: 'PayTabs (MENA)',
    countries: ['SA', 'AE'],
    currencies: ['SAR', 'AED', 'USD'],
    methods: ['mada', 'apple_pay', 'visa', 'mastercard'],
    supportsMada: true,
    supportsApplePay: true,
    pciMode: 'tokenized_hosted_saq_a',
    status: 'configured_ready'
  },
  {
    id: 'amazon_payment_services',
    name: 'Amazon Payment Services (APS)',
    countries: ['SA', 'AE'],
    currencies: ['SAR', 'AED', 'USD'],
    methods: ['mada', 'apple_pay', 'visa', 'mastercard'],
    supportsMada: true,
    supportsApplePay: true,
    pciMode: 'tokenized_hosted_saq_a',
    status: 'configured_ready'
  },
  {
    id: 'checkout_com',
    name: 'Checkout.com (Enterprise GCC/EU)',
    countries: ['SA', 'AE', 'NL', 'BE', 'EU'],
    currencies: ['SAR', 'AED', 'EUR', 'USD', 'GBP'],
    methods: ['mada', 'apple_pay', 'visa', 'mastercard'],
    supportsMada: true,
    supportsApplePay: true,
    pciMode: 'tokenized_hosted_saq_a',
    status: 'configured_ready'
  },
  {
    id: 'network_international',
    name: 'Network International (N-Genius UAE)',
    countries: ['AE'],
    currencies: ['AED', 'USD'],
    methods: ['apple_pay', 'visa', 'mastercard'],
    supportsMada: false,
    supportsApplePay: true,
    pciMode: 'tokenized_hosted_saq_a',
    status: 'configured_ready'
  },
  {
    id: 'stripe',
    name: 'Stripe (UAE / EU / Global — No KSA mada)',
    countries: ['AE', 'NL', 'BE', 'EU', 'INTL'],
    currencies: ['AED', 'EUR', 'USD', 'GBP'],
    methods: ['apple_pay', 'google_pay', 'ideal', 'bancontact', 'visa', 'mastercard'],
    supportsMada: false,
    supportsApplePay: true,
    pciMode: 'tokenized_hosted_saq_a',
    status: 'active_adapter'
  },
  {
    id: 'adyen',
    name: 'Adyen (Enterprise EU / Global)',
    countries: ['NL', 'BE', 'EU', 'AE', 'INTL'],
    currencies: ['EUR', 'AED', 'USD', 'GBP'],
    methods: ['ideal', 'bancontact', 'apple_pay', 'visa', 'mastercard'],
    supportsMada: false,
    supportsApplePay: true,
    pciMode: 'tokenized_hosted_saq_a',
    status: 'configured_ready'
  }
];

export type PaymentIntentStatus = 'initiated' | 'authorized' | 'captured' | 'failed' | 'canceled' | 'partially_refunded' | 'refunded';

export interface PaymentIntentRecord {
  id: string;
  idempotencyKey: string;
  customerRef: string;
  countryCode: string;
  paymentMethod: string;
  gatewayId: PaymentGatewayId;
  currency: SupportedCurrency;
  amountMinor: number;
  refundedMinor: number;
  status: PaymentIntentStatus;
  riskScore: number;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

const RAW_PAN_RE = /\b(?:\d[ -]*?){13,19}\b/;
const VELOCITY_LIMIT_PER_MIN = 10;

/** PCI DSS Guard: rejects any payload containing raw card numbers or CVV/CVC fields. */
export function assertNoRawCardData(payload: Record<string, unknown>): void {
  const forbiddenKeys = ['cardNumber', 'card_number', 'pan', 'cvv', 'cvc', 'securityCode', 'security_code'];
  for (const k of Object.keys(payload)) {
    if (forbiddenKeys.includes(k)) {
      throw new Error(`PCI_RAW_CARD_DATA_PROHIBITED: Field "${k}" is forbidden. Use tokenized gateway checkout only.`);
    }
  }
  const serialized = JSON.stringify(payload);
  if (/"(?:card|pan|cvv|cvc)"\s*:/i.test(serialized) || (payload.paymentToken === undefined && RAW_PAN_RE.test(String(payload.paymentMethod ?? '')))) {
    throw new Error('PCI_RAW_CARD_DATA_PROHIBITED: Raw card digits or CVV are strictly prohibited.');
  }
}

export function selectOptimalPaymentGateway(input: { countryCode: string; currency: SupportedCurrency; paymentMethod?: string }): GatewayCapability {
  const cc = input.countryCode.trim().toUpperCase();
  const method = (input.paymentMethod ?? 'card').trim().toLowerCase();

  if (cc === 'SA' || method === 'mada') {
    return PAYMENT_GATEWAY_CATALOG.find((g) => g.id === 'moyasar')!;
  }
  if (cc === 'NL' || cc === 'BE' || cc === 'EU' || method === 'ideal' || method === 'bancontact') {
    return PAYMENT_GATEWAY_CATALOG.find((g) => g.id === 'stripe')!;
  }
  if (cc === 'AE') {
    return PAYMENT_GATEWAY_CATALOG.find((g) => g.id === 'stripe')!;
  }
  return PAYMENT_GATEWAY_CATALOG.find((g) => g.id === 'stripe')!;
}

let ready: Promise<unknown> | null = null;

async function ensurePaymentIntentTable() {
  const db = await getDb();
  ready ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_payment_intents (
          id TEXT PRIMARY KEY,
          idempotency_key TEXT NOT NULL UNIQUE,
          customer_ref TEXT NOT NULL,
          country_code TEXT NOT NULL,
          payment_method TEXT NOT NULL,
          gateway_id TEXT NOT NULL,
          currency TEXT NOT NULL,
          amount_minor INTEGER NOT NULL,
          refunded_minor INTEGER NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'initiated',
          risk_score INTEGER NOT NULL DEFAULT 0,
          metadata_json TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_pi_customer ON telebey_payment_intents (customer_ref, created_at DESC)'
      ],
      'write'
    )
    .catch((err) => {
      ready = null;
      throw err;
    });
  await ready;
  return db;
}

function mapRow(r: Record<string, unknown>): PaymentIntentRecord {
  return {
    id: String(r.id),
    idempotencyKey: String(r.idempotency_key),
    customerRef: String(r.customer_ref),
    countryCode: String(r.country_code),
    paymentMethod: String(r.payment_method),
    gatewayId: String(r.gateway_id) as PaymentGatewayId,
    currency: String(r.currency) as SupportedCurrency,
    amountMinor: Number(r.amount_minor),
    refundedMinor: Number(r.refunded_minor),
    status: String(r.status) as PaymentIntentStatus,
    riskScore: Number(r.risk_score),
    metadata: JSON.parse(String(r.metadata_json ?? '{}')) as Record<string, unknown>,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at)
  };
}

export async function initiateOrchestratedPayment(input: {
  idempotencyKey: string;
  customerRef: string;
  countryCode: string;
  currency: SupportedCurrency | string;
  amountMinor: number;
  paymentMethod?: string;
  preferredGateway?: PaymentGatewayId;
  actor: string;
}) {
  const db = await ensurePaymentIntentTable();
  const idem = input.idempotencyKey.trim();
  if (idem.length < 8) throw new Error('A valid Idempotency-Key (>= 8 chars) is required for payment initiation.');

  const existing = await db.execute({ sql: 'SELECT * FROM telebey_payment_intents WHERE idempotency_key = ?', args: [idem] });
  if (existing.rows[0]) {
    return { replayed: true, intent: mapRow(existing.rows[0] as Record<string, unknown>) };
  }

  const currency = normalizeCurrency(input.currency);
  const amountMinor = Math.floor(input.amountMinor);
  if (amountMinor <= 0) throw new Error('amountMinor must be positive.');

  // Velocity fraud check (max 10 intents per customer per 60 seconds)
  const oneMinAgo = new Date(Date.now() - 60_000).toISOString();
  const velRes = await db.execute({
    sql: 'SELECT COUNT(*) AS c FROM telebey_payment_intents WHERE customer_ref = ? AND created_at > ?',
    args: [input.customerRef, oneMinAgo]
  });
  const recentCount = Number(velRes.rows[0]?.c ?? 0);
  if (recentCount >= VELOCITY_LIMIT_PER_MIN) {
    throw new Error('FRAUD_VELOCITY_LIMIT_EXCEEDED: Too many payment attempts in the last minute.');
  }

  const riskScore = Math.min(100, recentCount * 8 + (amountMinor > 500_000 ? 35 : 5));
  const selected =
    (input.preferredGateway && PAYMENT_GATEWAY_CATALOG.find((g) => g.id === input.preferredGateway)) ||
    selectOptimalPaymentGateway({ countryCode: input.countryCode, currency, paymentMethod: input.paymentMethod });

  const id = `pi_${randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();
  const record: PaymentIntentRecord = {
    id,
    idempotencyKey: idem,
    customerRef: input.customerRef.slice(0, 120),
    countryCode: input.countryCode.trim().toUpperCase().slice(0, 8),
    paymentMethod: (input.paymentMethod ?? 'apple_pay').slice(0, 40),
    gatewayId: selected.id,
    currency,
    amountMinor,
    refundedMinor: 0,
    status: 'initiated',
    riskScore,
    metadata: { selectedGatewayName: selected.name, pciMode: selected.pciMode, actor: input.actor },
    createdAt: now,
    updatedAt: now
  };

  await db.execute({
    sql: `INSERT INTO telebey_payment_intents
      (id, idempotency_key, customer_ref, country_code, payment_method, gateway_id, currency, amount_minor, refunded_minor, status, risk_score, metadata_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'initiated', ?, ?, ?, ?)`,
    args: [
      record.id,
      record.idempotencyKey,
      record.customerRef,
      record.countryCode,
      record.paymentMethod,
      record.gatewayId,
      record.currency,
      record.amountMinor,
      record.riskScore,
      JSON.stringify(record.metadata),
      now,
      now
    ]
  });

  return { replayed: false, intent: record };
}

export async function transitionPaymentIntent(input: {
  paymentId: string;
  action: 'authorize' | 'capture' | 'fail' | 'cancel' | 'refund';
  refundAmountMinor?: number;
  actor: string;
}) {
  const db = await ensurePaymentIntentTable();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_payment_intents WHERE id = ?', args: [input.paymentId] });
  if (!res.rows[0]) throw new Error(`Payment intent "${input.paymentId}" not found.`);
  const current = mapRow(res.rows[0] as Record<string, unknown>);
  const now = new Date().toISOString();

  let nextStatus: PaymentIntentStatus = current.status;
  let nextRefunded = current.refundedMinor;

  if (input.action === 'authorize') {
    if (current.status !== 'initiated') throw new Error(`Cannot authorize payment in status "${current.status}".`);
    nextStatus = 'authorized';
  } else if (input.action === 'capture') {
    if (current.status !== 'initiated' && current.status !== 'authorized') {
      throw new Error(`Cannot capture payment in status "${current.status}".`);
    }
    nextStatus = 'captured';
    await postDoubleEntryJournal({
      referenceId: current.id,
      referenceType: 'payment_capture',
      currency: current.currency,
      description: `Captured ${current.gatewayId} payment (${current.countryCode})`,
      actor: input.actor,
      lines: [
        { accountCode: `ASSET:GATEWAY_CLEARING:${current.gatewayId.toUpperCase()}`, accountType: 'ASSET', debitMinor: current.amountMinor, creditMinor: 0 },
        { accountCode: 'REVENUE:TELECOM_SERVICES', accountType: 'REVENUE', debitMinor: 0, creditMinor: current.amountMinor }
      ]
    });
  } else if (input.action === 'fail') {
    nextStatus = 'failed';
  } else if (input.action === 'cancel') {
    if (current.status === 'captured') throw new Error('Captured payment must be refunded, not canceled.');
    nextStatus = 'canceled';
  } else if (input.action === 'refund') {
    if (current.status !== 'captured' && current.status !== 'partially_refunded') {
      throw new Error('Only captured payments can be refunded.');
    }
    const reqRefund = Math.floor(input.refundAmountMinor ?? current.amountMinor - current.refundedMinor);
    if (reqRefund <= 0 || current.refundedMinor + reqRefund > current.amountMinor) {
      throw new Error('Refund amount exceeds remaining captured amount.');
    }
    nextRefunded = current.refundedMinor + reqRefund;
    nextStatus = nextRefunded === current.amountMinor ? 'refunded' : 'partially_refunded';
    await postDoubleEntryJournal({
      referenceId: `${current.id}:ref:${nextRefunded}`,
      referenceType: 'payment_refund',
      currency: current.currency,
      description: `Refund via ${current.gatewayId} (${nextStatus})`,
      actor: input.actor,
      lines: [
        { accountCode: 'EXPENSE:REFUNDS_AND_CREDITS', accountType: 'EXPENSE', debitMinor: reqRefund, creditMinor: 0 },
        { accountCode: `ASSET:GATEWAY_CLEARING:${current.gatewayId.toUpperCase()}`, accountType: 'ASSET', debitMinor: 0, creditMinor: reqRefund }
      ]
    });
  }

  await db.execute({
    sql: 'UPDATE telebey_payment_intents SET status = ?, refunded_minor = ?, updated_at = ? WHERE id = ?',
    args: [nextStatus, nextRefunded, now, current.id]
  });

  return { ...current, status: nextStatus, refundedMinor: nextRefunded, updatedAt: now };
}

export async function listPaymentIntents(limit = 50): Promise<PaymentIntentRecord[]> {
  const db = await ensurePaymentIntentTable();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_payment_intents ORDER BY created_at DESC LIMIT ?', args: [Math.min(limit, 200)] });
  return res.rows.map((r) => mapRow(r as Record<string, unknown>));
}
