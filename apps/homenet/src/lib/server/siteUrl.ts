/** Address of the site for links that leave it: PUBLIC_SITE_URL, else the address of this request. */
export function publicSiteUrl(fallbackOrigin: string): string {
  const configured = (process.env.PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '');
  return configured || fallbackOrigin;
}
