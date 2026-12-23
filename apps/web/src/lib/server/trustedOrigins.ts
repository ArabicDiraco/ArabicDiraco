/**
 * Whether a page on this address may call `/api/homenet` in the name of someone who is logged in: only the addresses that
 * were set for this website and its HomeNet. Never write a domain here: whoever owns it could act for our visitors.
 */
export function isTrustedOrigin(origin: string | null, vars: Record<string, string | undefined> = process.env): boolean {
  if (!origin) return false;
  try {
    const { protocol, hostname } = new URL(origin);
    if (vars.NODE_ENV !== 'production' && (hostname === 'localhost' || hostname === '127.0.0.1')) return true;
    if (protocol !== 'https:') return false;
  } catch {
    return false;
  }
  return [vars.PUBLIC_SITE_URL, vars.PUBLIC_HOMENET_URL, vars.HOMENET_API_URL].some((address) => {
    try {
      return !!address?.trim() && new URL(address).origin === origin;
    } catch {
      return false;
    }
  });
}
