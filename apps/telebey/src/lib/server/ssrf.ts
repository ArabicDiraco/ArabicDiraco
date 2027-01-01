import { isIP } from 'node:net';

/**
 * Outbound SSRF protection (OWASP API7:2023).
 * Blocks loopback, RFC1918 private ranges, AWS/cloud metadata (169.254.169.254),
 * link-local, CGNAT, IPv6 ULA/loopback, and non-HTTP(S) schemes.
 */

const BLOCKED_HOSTS = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata.goog',
  'instance-data',
  '169.254.169.254'
]);

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & AWS IMDS
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function isPrivateIpv6(ip: string): boolean {
  const lower = ip.toLowerCase().replace(/^\[|\]$/g, '');
  if (lower === '::' || lower === '::1') return true;
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // fc00::/7 ULA
  if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) return true; // fe80::/10 link-local
  if (lower.startsWith('ff')) return true; // multicast
  // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1)
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(lower);
  if (mapped) return isPrivateIpv4(mapped[1]);
  return false;
}

export function isSafeOutboundUrl(rawUrl: string, opts: { allowHttp?: boolean } = {}): { ok: true; url: URL } | { ok: false; reason: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, reason: 'Invalid URL format.' };
  }

  const allowedProtocols = opts.allowHttp ? ['https:', 'http:'] : ['https:'];
  if (!allowedProtocols.includes(parsed.protocol)) {
    return { ok: false, reason: `Protocol ${parsed.protocol} is not permitted.` };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'Embedded URL credentials are not permitted.' };
  }

  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (!host || BLOCKED_HOSTS.has(host) || host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.localhost')) {
    return { ok: false, reason: `Host ${host || '(empty)'} is blocked by SSRF policy.` };
  }

  const ipVer = isIP(host.replace(/^\[|\]$/g, ''));
  if (ipVer === 4 && isPrivateIpv4(host)) {
    return { ok: false, reason: `Private or link-local IPv4 (${host}) is blocked by SSRF policy.` };
  }
  if (ipVer === 6 && isPrivateIpv6(host)) {
    return { ok: false, reason: `Private or loopback IPv6 (${host}) is blocked by SSRF policy.` };
  }

  return { ok: true, url: parsed };
}

export function assertSafeOutboundUrl(rawUrl: string, opts: { allowHttp?: boolean } = {}): URL {
  const verdict = isSafeOutboundUrl(rawUrl, opts);
  if (!verdict.ok) throw new Error(verdict.reason);
  return verdict.url;
}
