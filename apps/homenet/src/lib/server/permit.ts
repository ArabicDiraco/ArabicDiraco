/** Advertising permits of the Dubai Land Department. HomeNet stores what is on them; Admin checks if they are right. */

const AUTHORITY = 'dubailand.gov.ae';

const westernDigits = (text: string) =>
  text.replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (digit) => String(digit.charCodeAt(0) & 0xf));

/** The number as it is shown; empty when there is none, null when it cannot be a permit number. */
export function readPermitNo(raw: string): string | null {
  const number = westernDigits(raw.normalize('NFKC')).replace(/\s+/g, '');
  return !number || /^(?=.*\d)[a-z\d/-]{4,40}$/i.test(number) ? number : null;
}

/** The address in the permit's QR code. Only the authority's own site is accepted, so a permit cannot be faked with it. */
export function readPermitUrl(raw: string): string | null {
  const text = raw.trim();
  if (!text) return '';
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    const official = url.hostname === AUTHORITY || url.hostname.endsWith(`.${AUTHORITY}`);
    if (!official || url.port || url.username || url.password) return null;
    url.protocol = 'https:';
    return url.href.length <= 400 ? url.href : null;
  } catch {
    return null;
  }
}

export const PERMIT_NO_PROBLEM = 'This is not a permit number. Use the number that is on the permit.';
export const PERMIT_URL_PROBLEM = 'Use the link in the QR code of the permit. It starts with https:// and is on dubailand.gov.ae.';
