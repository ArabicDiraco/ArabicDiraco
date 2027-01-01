/**
 * Telebey Central Deterministic SKU Generator
 * Format: TELE-{BRAND}-{MODEL}-{CAPACITY}-{COLOR}
 * Examples:
 *   TELE-APL-IP16P-256-NAT
 *   TELE-APL-AIRPODS-PRO3-WHT
 *   TELE-SAM-S24U-256-BLK
 *   TELE-SNY-WH1000XM5-BLK
 */

const BRAND_CODES: Record<string, string> = {
  apple: 'APL',
  samsung: 'SAM',
  google: 'GGL',
  sony: 'SNY',
  xiaomi: 'XIA',
  oneplus: 'ONP',
  lenovo: 'LEN',
  hp: 'HP',
  dell: 'DEL',
  asus: 'ASU',
  jbl: 'JBL',
  bose: 'BOS',
  garmin: 'GRM',
  'tp-link': 'TPL',
  tplink: 'TPL',
  anker: 'ANK',
  huawei: 'HUA',
  netgear: 'NTG',
  ubiquiti: 'UBQ',
  nintendo: 'NIN',
  microsoft: 'MSF',
  philips: 'PHL',
  ring: 'RNG',
  belkin: 'BLK',
  logitech: 'LOG',
  shure: 'SHR'
};

const COLOR_CODES: Record<string, string> = {
  black: 'BLK',
  'titanium black': 'BLK',
  'phantom black': 'BLK',
  'midnight': 'MDN',
  'space black': 'SBK',
  'space gray': 'SGR',
  'space grey': 'SGR',
  graphite: 'GRP',
  white: 'WHT',
  starlight: 'STL',
  silver: 'SLV',
  platinum: 'PLT',
  natural: 'NAT',
  'natural titanium': 'NAT',
  'desert titanium': 'DST',
  gold: 'GLD',
  blue: 'BLU',
  navy: 'NVY',
  green: 'GRN',
  red: 'RED',
  pink: 'PNK',
  purple: 'PRP',
  violet: 'VLT',
  yellow: 'YLW',
  orange: 'ORG',
  gray: 'GRY',
  grey: 'GRY',
  beige: 'BGE',
  cream: 'CRM'
};

function cleanAlnum(input: string): string {
  return String(input || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '')
    .toUpperCase();
}

export function brandToCode(brand: string): string {
  const key = String(brand || '').trim().toLowerCase();
  if (BRAND_CODES[key]) return BRAND_CODES[key];
  const cleaned = cleanAlnum(brand);
  return (cleaned.slice(0, 3) || 'GEN').padEnd(3, 'X').slice(0, 3);
}

export function colorToCode(color: string): string {
  const key = String(color || '').trim().toLowerCase();
  if (!key) return '';
  if (COLOR_CODES[key]) return COLOR_CODES[key];
  for (const [name, code] of Object.entries(COLOR_CODES)) {
    if (key.includes(name)) return code;
  }
  return cleanAlnum(color).slice(0, 3);
}

export function storageToCode(storage: string): string {
  const s = String(storage || '').trim().toUpperCase();
  if (!s) return '';
  const tb = /(\d+)\s*TB/.exec(s);
  if (tb) return `${tb[1]}T`;
  const gb = /(\d+)\s*GB/.exec(s);
  if (gb) return gb[1];
  return cleanAlnum(s).slice(0, 4);
}

export function modelToCode(model: string, brand: string): string {
  const raw = String(model || '').trim();
  const stripped = raw.replace(new RegExp(`^${brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*`, 'i'), '').trim();
  // Compress common naming patterns cleanly (e.g. "iPhone 16 Pro" -> "IP16P", "Galaxy S24 Ultra" -> "S24U")
  const iphone = /iphone\s*(\d+)\s*(pro\s*max|pro|plus|mini|e)?/i.exec(stripped);
  if (iphone) {
    const suffixMap: Record<string, string> = { 'pro max': 'PM', pro: 'P', plus: 'PL', mini: 'M', e: 'E' };
    const suf = iphone[2] ? suffixMap[iphone[2].toLowerCase().replace(/\s+/g, ' ')] ?? '' : '';
    return `IP${iphone[1]}${suf}`;
  }
  const galaxy = /galaxy\s*([szafm]\d+)\s*(ultra|plus|\+|fe)?/i.exec(stripped);
  if (galaxy) {
    const suf = galaxy[2] ? (galaxy[2].toLowerCase() === 'ultra' ? 'U' : galaxy[2].toLowerCase() === 'fe' ? 'FE' : 'P') : '';
    return `${galaxy[1].toUpperCase()}${suf}`;
  }
  const airpods = /airpods\s*(pro|max)?\s*(\d*)/i.exec(stripped);
  if (airpods) {
    return ['AIRPODS', airpods[1] ? `${airpods[1].toUpperCase()}${airpods[2] || ''}` : airpods[2] || ''].filter(Boolean).join('-');
  }
  const tokens = stripped
    .replace(/[^A-Za-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .join('');
  return cleanAlnum(tokens || stripped || 'ITEM').slice(0, 12) || 'ITEM';
}

export interface SkuInput {
  brand: string;
  model: string;
  mpn?: string;
  storage?: string;
  color?: string;
  existingSkus?: Set<string>;
}

export function generateTelebeySku(input: SkuInput): string {
  const brandCode = brandToCode(input.brand);
  const modelCode = modelToCode(input.model || input.mpn || 'ITEM', input.brand);
  const storageCode = storageToCode(input.storage || '');
  const colorCode = colorToCode(input.color || '');

  const parts = ['TELE', brandCode, modelCode];
  if (storageCode) parts.push(storageCode);
  if (colorCode) parts.push(colorCode);

  const base = parts.join('-').replace(/-+/g, '-');
  if (!input.existingSkus || !input.existingSkus.has(base)) {
    input.existingSkus?.add(base);
    return base;
  }

  let seq = 2;
  while (input.existingSkus.has(`${base}-V${seq}`)) seq += 1;
  const unique = `${base}-V${seq}`;
  input.existingSkus.add(unique);
  return unique;
}
