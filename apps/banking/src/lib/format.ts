/**
 * Display helpers. Amounts arrive from the API as decimal strings ("-1250.50") and are only ever re-grouped as
 * text here: nothing in the browser or this server converts money to a floating-point number.
 */

const AMOUNT = /^(-?)(\d+)(?:\.(\d+))?$/;

/** "1234567.5" → "1,234,567.5"; anything that is not a plain decimal is returned as it came. */
export function groupDigits(amount: string): string {
  const m = AMOUNT.exec(amount.trim());
  if (!m) return amount;
  const [, sign, whole, frac] = m;
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}${grouped}${frac !== undefined ? `.${frac}` : ''}`;
}

/** "−1,250.50 AED"; a true minus sign so it reads well in both directions. */
export function money(amount: string | null | undefined, currency: string, opts: { signed?: boolean } = {}): string {
  if (amount === null || amount === undefined || amount === '') return '—';
  const negative = amount.trim().startsWith('-');
  const body = groupDigits(negative ? amount.trim().slice(1) : amount.trim());
  const sign = negative ? '−' : opts.signed && !isZero(amount) ? '+' : '';
  return `${sign}${body} ${currency}`;
}

export function isNegative(amount: string): boolean {
  return amount.trim().startsWith('-') && !isZero(amount);
}

export function isZero(amount: string): boolean {
  return /^-?0*(?:\.0*)?$/.test(amount.trim());
}

/**
 * Checks what a person typed as an amount before it is sent: digits with an optional decimal point and at most
 * `decimals` places. The API checks it again against the currency's minor units.
 */
export function validAmount(input: string, decimals = 2): boolean {
  const re = new RegExp(`^\\d{1,12}(?:\\.\\d{1,${decimals}})?$`);
  return re.test(input.trim()) && !isZero(input);
}

export function date(iso: string | null | undefined, lang: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(lang === 'ar' ? 'ar-AE' : 'en-GB', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Dubai'
  });
}

export function day(iso: string | null | undefined, lang: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(lang === 'ar' ? 'ar-AE' : 'en-GB', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'Asia/Dubai' });
}

/** "ADC1234567890123" → "ADC 1234 5678 9012 3" for reading; copying still uses the raw value. */
export function accountNumber(n: string | null | undefined): string {
  if (!n) return '—';
  if (!/^ADC\d+$/.test(n)) return n;
  return `ADC ${n.slice(3).replace(/(\d{4})(?=\d)/g, '$1 ')}`;
}

/** Status words from the API ("pending_approval") → a tone for the chip. */
export function tone(status: string): 'ok' | 'warn' | 'bad' | 'neutral' {
  switch (status) {
    case 'completed':
    case 'active':
    case 'verified':
    case 'clear':
    case 'cleared':
    case 'approved':
    case 'low':
      return 'ok';
    case 'pending':
    case 'pending_approval':
    case 'compliance_review':
    case 'processing':
    case 'created':
    case 'open':
    case 'in_review':
    case 'escalated':
    case 'review':
    case 'not_started':
    case 'reported':
    case 'requested':
    case 'inactive':
    case 'medium':
    case 'frozen':
    case 'restricted':
      return 'warn';
    case 'rejected':
    case 'failed':
    case 'returned':
    case 'closed':
    case 'cancelled':
    case 'match':
    case 'confirmed':
    case 'high':
    case 'critical':
      return 'bad';
    default:
      return 'neutral';
  }
}

/** A new key for each form a person opens, so a double submit or a retry cannot move money twice. */
export function newIdempotencyKey(): string {
  return crypto.randomUUID();
}
