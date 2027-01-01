/**
 * What must not be kept: passwords, codes, tokens and card numbers that people send by accident. And what must not go out: emojis and
 * marks that make an answer look like a program wrote it.
 */

const HIDDEN = '[REDACTED]';
const NAMES = 'password|passcode|passwd|pwd|pin|puk|otp|cvv|cvc|verification\\s*code|auth\\s*code|secret|token|api[_\\s-]*key|wachtwoord|pincode|mot\\s*de\\s*passe|code\\s*pin';
const SECRET_PATTERNS = [
  /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/g,
  /\bxapp-[0-9A-Za-z-]{10,}\b/g,
  /\b(?:sk|pk|rk)_(?:live|test)_[0-9A-Za-z]{10,}\b/g,
  /\bwhsec_[0-9A-Za-z]{10,}\b/g,
  /\bBearer\s+[A-Za-z0-9._~+/-]{12,}=*/gi,
  /\bLPA:1\$[^$\s]+\$\S+/gi,
  new RegExp(`\\b(?:${NAMES})\\s*[:=]\\s*[^\\s,;]{3,}`, 'gi'),
  // “My password is hunter2”, but not “my code is not working”.
  /\b(?:password|passcode|wachtwoord|mot\s*de\s*passe)\s+(?:is|est)\s+(?!(?:not|niet|pas|wrong|incorrect|invalid|expired|lost|still|the|a|always|never|fout|kwijt)\b)[^\s.,;]{3,}/gi,
  /\b(?:pin|puk|otp|code|pincode)\s+(?:is|est)\s+(?=\S*\d)[^\s.,;]{3,}/gi,
  /(?:كلمة\s*(?:المرور|السر)|الرقم\s*السري|رمز\s*(?:التحقق|الدخول))\s*(?:هي|هو)?\s*[:=]?\s*(?=\S*[\dA-Za-z])\S{3,}/g
];

/** A real card number has the right last digit, and starts with 2 to 6. The number of a SIM starts with 89 and stays readable. */
function isCard(digits) {
  if (digits.length < 13 || digits.length > 19 || !/^[2-6]/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let n = Number(digits[digits.length - 1 - i]);
    if (i % 2) n = n > 4 ? n * 2 - 9 : n * 2;
    sum += n;
  }
  return sum % 10 === 0;
}

const clean = (text) => text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();

/** For what people write. Names and numbers that belong to an account go in as they are: use `plain`. */
export function sanitizeForLog(input, maxLen = 2000) {
  let text = String(input ?? '');
  for (const pattern of SECRET_PATTERNS) text = text.replace(pattern, HIDDEN);
  text = text.replace(/(?<![\d.])\d(?:[ -]?\d){12,18}(?!\d)/g, (found) => (isCard(found.replace(/\D/g, '')) ? HIDDEN : found));
  return clean(text).slice(0, maxLen);
}
export const plain = (input, maxLen = 200) => clean(String(input ?? '')).slice(0, maxLen);

/** Takes out what somebody can be found with, before a text goes to a company that writes the drafts. */
export const withoutPeople = (text) =>
  sanitizeForLog(text, 800)
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email]')
    .replace(/\+?\d(?:[ ()-]?\d){6,}/g, '[number]')
    .replace(/(^|\s)@[\w.]{2,}/g, '$1[name]');

/** For a draft that a program wrote: no emojis, no marks, no openers that nobody says. */
export function stripAiSymbols(input, maxLen = 500) {
  return String(input || '')
    .replace(/\p{Extended_Pictographic}|[\uFE0F\u200D]/gu, '')
    .replace(/[*_`~#]+/g, '')
    .replace(/^\s*[-•▪▸→]+\s+/gm, '')
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/^(?:as an ai[^.?!]*[.?!]\s*|certainly[!,.]\s*|of course[!,.]\s*|absolutely[!,.]\s*)/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}
