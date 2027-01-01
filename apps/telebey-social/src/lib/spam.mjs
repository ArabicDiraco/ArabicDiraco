/** Holds back who writes too much at once, spam, and the same words again and again. Kept in memory: after a restart everybody starts clean. */

const senderBuckets = new Map();
const recentHashes = new Map();

const windowMs = () => Number(process.env.RATE_LIMIT_WINDOW_MS) || 60_000;
const mostInWindow = () => Number(process.env.RATE_LIMIT_MAX_PER_SENDER) || 8;

export function resetRateLimits() {
  senderBuckets.clear();
  recentHashes.clear();
}

export function checkRateLimit(platform, senderId) {
  const key = `${platform}:${senderId || 'anon'}`;
  const now = Date.now();
  const recent = (senderBuckets.get(key) || []).filter((t) => now - t < windowMs());
  const allowed = recent.length < mostInWindow();
  if (allowed) recent.push(now);
  senderBuckets.set(key, recent);
  if (senderBuckets.size > 10_000) {
    for (const [k, times] of senderBuckets) if (!times.length || now - times[times.length - 1] > windowMs()) senderBuckets.delete(k);
  }
  return allowed ? { allowed } : { allowed, reason: 'Sender rate limit exceeded' };
}

const SPAM_PATTERNS = [
  /\b(?:crypto\s*giveaway|double\s*your\s*(?:btc|eth|usdt)|airdrop\s*claim|guaranteed\s*profit|whatsapp\s*me\s*for\s*forex)\b/i,
  /\b(?:free\s*followers|buy\s*likes|click\s*bio\s*link|dm\s*me\s*for\s*promo|promote\s*it\s*on)\b/i
];

export function checkSpam({ platform, senderId, text }) {
  const clean = String(text || '').trim();
  if (!clean) return { spam: true, reason: 'Empty message' };
  if (clean.length > 4000) return { spam: true, reason: 'Oversized spam payload' };
  if (SPAM_PATTERNS.some((re) => re.test(clean)) || (clean.match(/https?:\/\//gi) || []).length >= 3) return { spam: true, reason: 'Matched spam/phishing filter' };

  const now = Date.now();
  const key = `${platform}:${senderId}:${clean.toLowerCase().slice(0, 120)}`;
  const before = recentHashes.get(key);
  recentHashes.set(key, now);
  if (recentHashes.size > 10_000) {
    for (const [k, at] of recentHashes) if (now - at > 120_000) recentHashes.delete(k);
  }
  return before && now - before < 120_000 ? { spam: true, reason: 'Duplicate message flood' } : { spam: false };
}
