/**
 * Labels for the banking (sandbox) console. The API decides everything (permissions, the second-person rules, balances);
 * these only describe what it returns. Amounts stay decimal text from the server.
 */

/** Status word from the API → badge class in cms.css. */
export function bankBadge(status: string | null | undefined): string {
  switch (status) {
    case 'active': case 'approved': case 'verified': case 'completed': case 'clear': case 'cleared': case 'low':
      return 'published';
    case 'pending': case 'pending_approval': case 'compliance_review': case 'processing': case 'created': case 'open':
    case 'in_review': case 'escalated': case 'review': case 'not_started': case 'requested': case 'medium': case 'frozen':
    case 'restricted': case 'reported':
      return 'changed';
    case 'rejected': case 'failed': case 'returned': case 'match': case 'confirmed': case 'high': case 'critical':
      return 'danger';
    case 'closed': case 'cancelled':
      return 'archived';
    default:
      return '';
  }
}

/** "pending_approval" → "Pending approval"; "sar_review" → "SAR review". */
export function bankLabel(word: string | null | undefined): string {
  if (!word) return '—';
  const special: Record<string, string> = { kyc: 'KYC', kyb: 'KYB', sar_review: 'SAR review', fx: 'FX' };
  if (special[word]) return special[word];
  const w = word.replace(/_/g, ' ');
  return w.charAt(0).toUpperCase() + w.slice(1);
}

/** "-1250.5", "AED" → "−1,250.5 AED". */
export function bankMoney(amount: string | null | undefined, currency: string, signed = false): string {
  if (!amount) return '—';
  const grouped = groupDigits(amount);
  const positive = signed && !amount.startsWith('-') && !/^0*(\.0*)?$/.test(amount);
  return `${positive ? '+' : ''}${grouped} ${currency}`;
}

/** "ADC1234567890123" → "ADC 1234 5678 9012 3". */
export function bankAccountNumber(n: string | null | undefined): string {
  if (!n) return '—';
  return /^ADC\d+$/.test(n) ? `ADC ${n.slice(3).replace(/(\d{4})(?=\d)/g, '$1 ')}` : n;
}

export function bankDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dubai' });
}

export const BANK_SANDBOX_NOTICE =
  'Sandbox. Arabic Diraco is not a licensed bank: every customer, balance, card and payment here is simulated and no real money moves.';
