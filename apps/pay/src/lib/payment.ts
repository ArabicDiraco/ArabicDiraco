/**
 * Diraco Pay: the payment details a visitor fills in, how they are checked and shown.
 * Shared by the server and the pages; no secrets here.
 */

export const CURRENCIES = ['EUR', 'AED', 'USD'] as const;
export type Currency = (typeof CURRENCIES)[number];

export const MIN_AMOUNT = 1;
export const MAX_AMOUNT = 1_000_000;
export const MAX_REFERENCE = 40;
export const MAX_NOTE = 200;

export interface PaymentDetails {
  amount: number;
  currency: Currency;
  reference: string;
  payerName: string;
  payerEmail: string;
  note: string;
}

export type FieldErrors = Partial<Record<keyof PaymentDetails, string>>;

/** The raw form values, kept as typed so the form can be shown again with them. */
export type PaymentInput = Record<keyof PaymentDetails, string>;

export function emptyInput(): PaymentInput {
  return { amount: '', currency: 'EUR', reference: '', payerName: '', payerEmail: '', note: '' };
}

export function readInput(source: { get(name: string): FormDataEntryValue | string | null }): PaymentInput {
  const text = (name: string) => {
    const value = source.get(name);
    return typeof value === 'string' ? value.trim() : '';
  };
  return {
    amount: text('amount'),
    currency: text('currency') || 'EUR',
    reference: text('reference'),
    payerName: text('payerName'),
    payerEmail: text('payerEmail'),
    note: text('note')
  };
}

/** "1.250,50" and "1,250.50" are both read as 1250.5; at most two decimals. */
export function parseAmount(value: string): number | null {
  const cleaned = value.replace(/\s/g, '');
  if (!cleaned) return null;
  let normalized = cleaned;
  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');
  if (lastComma > lastDot) {
    normalized = cleaned.replace(/\./g, '').replace(',', '.');
  } else {
    normalized = cleaned.replace(/,/g, '');
  }
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const amount = Number(normalized);
  return Number.isFinite(amount) ? amount : null;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validate(input: PaymentInput): { details: PaymentDetails | null; errors: FieldErrors } {
  const errors: FieldErrors = {};

  const amount = parseAmount(input.amount);
  if (amount === null) errors.amount = 'Enter an amount, for example 250 or 250.50.';
  else if (amount < MIN_AMOUNT) errors.amount = `The amount must be at least ${MIN_AMOUNT}.`;
  else if (amount > MAX_AMOUNT) errors.amount = 'For amounts this large, please contact us.';

  const currency = (CURRENCIES as readonly string[]).includes(input.currency) ? (input.currency as Currency) : null;
  if (!currency) errors.currency = 'Choose a currency.';

  if (!input.reference) errors.reference = 'Enter the invoice or reference number.';
  else if (input.reference.length > MAX_REFERENCE) errors.reference = `Use at most ${MAX_REFERENCE} characters.`;
  else if (!/^[A-Za-z0-9][A-Za-z0-9\-_/. ]*$/.test(input.reference)) errors.reference = 'Use letters, numbers, spaces and - _ / . only.';

  if (!input.payerName) errors.payerName = 'Enter your name or company name.';
  else if (input.payerName.length > 100) errors.payerName = 'Use at most 100 characters.';

  if (!EMAIL.test(input.payerEmail) || input.payerEmail.length > 200) errors.payerEmail = 'Enter a valid email address for the receipt.';

  if (input.note.length > MAX_NOTE) errors.note = `Use at most ${MAX_NOTE} characters.`;

  if (Object.keys(errors).length) return { details: null, errors };
  return {
    details: {
      amount: amount!,
      currency: currency!,
      reference: input.reference,
      payerName: input.payerName,
      payerEmail: input.payerEmail,
      note: input.note
    },
    errors
  };
}

export function formatMoney(amount: number, currency: string): string {
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(amount);
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(iso)) + ' UTC';
}

/** The details as form values again, e.g. to fill the form when the payer goes back to change them. */
export function toInput(details: PaymentDetails): PaymentInput {
  return {
    amount: details.amount.toFixed(2),
    currency: details.currency,
    reference: details.reference,
    payerName: details.payerName,
    payerEmail: details.payerEmail,
    note: details.note
  };
}
