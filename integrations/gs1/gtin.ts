/**
 * GS1 GTIN Validation, Normalization & Digital Link Resolver
 * Implements official GS1 General Specifications Modulo-10 Check Digit algorithm
 * for GTIN-8, GTIN-12 (UPC-A), GTIN-13 (EAN-13), and GTIN-14.
 *
 * Reference: https://www.gs1.org/services/how-calculate-check-digit-manually
 */

export type GtinFormat = 'GTIN-8' | 'GTIN-12' | 'GTIN-13' | 'GTIN-14';

export interface GtinValidationResult {
  raw: string;
  normalized: string;
  gtin14: string;
  format: GtinFormat | null;
  valid: boolean;
  expectedCheckDigit: number | null;
  actualCheckDigit: number | null;
  gs1Prefix: string;
  gs1Region: string;
  digitalLinkUri: string | null;
  reason?: string;
}

const GS1_PREFIX_RANGES: Array<[number, number, string]> = [
  [0, 19, 'GS1 US'],
  [30, 39, 'GS1 US'],
  [60, 139, 'GS1 US'],
  [300, 379, 'GS1 France'],
  [400, 440, 'GS1 Germany'],
  [450, 459, 'GS1 Japan'],
  [490, 499, 'GS1 Japan'],
  [471, 471, 'GS1 Taiwan'],
  [489, 489, 'GS1 Hong Kong'],
  [500, 509, 'GS1 UK'],
  [540, 549, 'GS1 Belgium & Luxembourg'],
  [628, 628, 'GS1 Saudi Arabia'],
  [629, 629, 'GS1 United Arab Emirates'],
  [690, 699, 'GS1 China'],
  [760, 769, 'GS1 Switzerland'],
  [800, 839, 'GS1 Italy'],
  [840, 849, 'GS1 Spain'],
  [870, 879, 'GS1 Netherlands'],
  [880, 880, 'GS1 South Korea'],
  [888, 888, 'GS1 Singapore']
];

export function computeGs1CheckDigit(digitsWithoutCheck: string): number {
  let sum = 0;
  // GS1 weights alternate 3 and 1 starting from the rightmost digit before the check digit
  for (let i = digitsWithoutCheck.length - 1, pos = 0; i >= 0; i--, pos++) {
    const d = digitsWithoutCheck.charCodeAt(i) - 48;
    sum += d * (pos % 2 === 0 ? 3 : 1);
  }
  return (10 - (sum % 10)) % 10;
}

export function lookupGs1PrefixRegion(gtin13Or14: string): { prefix: string; region: string } {
  const padded = gtin13Or14.padStart(13, '0').slice(-13);
  const prefix = padded.slice(0, 3);
  const num = Number(prefix);
  for (const [lo, hi, label] of GS1_PREFIX_RANGES) {
    if (num >= lo && num <= hi) return { prefix, region: label };
  }
  return { prefix, region: 'GS1 International' };
}

export function validateGtin(rawInput: string | null | undefined): GtinValidationResult {
  const raw = String(rawInput ?? '').trim();
  const digits = raw.replace(/[\s-]+/g, '');
  if (!digits) {
    return {
      raw,
      normalized: '',
      gtin14: '',
      format: null,
      valid: false,
      expectedCheckDigit: null,
      actualCheckDigit: null,
      gs1Prefix: '',
      gs1Region: '',
      digitalLinkUri: null,
      reason: 'Missing GTIN'
    };
  }
  if (!/^\d+$/.test(digits)) {
    return {
      raw,
      normalized: digits,
      gtin14: '',
      format: null,
      valid: false,
      expectedCheckDigit: null,
      actualCheckDigit: null,
      gs1Prefix: '',
      gs1Region: '',
      digitalLinkUri: null,
      reason: 'GTIN must contain digits only'
    };
  }

  const formatMap: Record<number, GtinFormat> = {
    8: 'GTIN-8',
    12: 'GTIN-12',
    13: 'GTIN-13',
    14: 'GTIN-14'
  };
  const format = formatMap[digits.length] ?? null;
  if (!format) {
    return {
      raw,
      normalized: digits,
      gtin14: '',
      format: null,
      valid: false,
      expectedCheckDigit: null,
      actualCheckDigit: null,
      gs1Prefix: '',
      gs1Region: '',
      digitalLinkUri: null,
      reason: `Invalid GTIN length (${digits.length}); expected 8, 12, 13, or 14 digits`
    };
  }

  // Reject all-zero placeholder GTINs
  if (/^0+$/.test(digits)) {
    return {
      raw,
      normalized: digits,
      gtin14: digits.padStart(14, '0'),
      format,
      valid: false,
      expectedCheckDigit: 0,
      actualCheckDigit: 0,
      gs1Prefix: '000',
      gs1Region: '',
      digitalLinkUri: null,
      reason: 'All-zero placeholder GTIN is invalid'
    };
  }

  const body = digits.slice(0, -1);
  const actualCheckDigit = Number(digits.slice(-1));
  const expectedCheckDigit = computeGs1CheckDigit(body);
  const valid = actualCheckDigit === expectedCheckDigit;
  const gtin14 = digits.padStart(14, '0');
  const { prefix, region } = lookupGs1PrefixRegion(digits);

  return {
    raw,
    normalized: digits,
    gtin14,
    format,
    valid,
    expectedCheckDigit,
    actualCheckDigit,
    gs1Prefix: prefix,
    gs1Region: region,
    digitalLinkUri: valid ? `https://id.gs1.org/01/${gtin14}` : null,
    reason: valid ? undefined : `Check digit mismatch: expected ${expectedCheckDigit}, got ${actualCheckDigit}`
  };
}

export function extractGtinSet(values: Array<string | null | undefined>): {
  gtin8: string;
  gtin12: string;
  gtin13: string;
  gtin14: string;
  primaryGtin: string;
  verified: boolean;
  validationErrors: string[];
} {
  let gtin8 = '';
  let gtin12 = '';
  let gtin13 = '';
  let gtin14 = '';
  const validationErrors: string[] = [];

  for (const v of values) {
    if (!v || !String(v).trim()) continue;
    const res = validateGtin(v);
    if (!res.valid) {
      validationErrors.push(`${res.raw}: ${res.reason}`);
      continue;
    }
    if (res.format === 'GTIN-8' && !gtin8) gtin8 = res.normalized;
    if (res.format === 'GTIN-12' && !gtin12) gtin12 = res.normalized;
    if (res.format === 'GTIN-13' && !gtin13) gtin13 = res.normalized;
    if (res.format === 'GTIN-14' && !gtin14) gtin14 = res.normalized;
  }

  const primaryGtin = gtin13 || gtin12 || gtin14 || gtin8;
  if (primaryGtin && !gtin14) gtin14 = primaryGtin.padStart(14, '0');
  return { gtin8, gtin12, gtin13, gtin14, primaryGtin, verified: Boolean(primaryGtin), validationErrors };
}
