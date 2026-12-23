/**
 * The public address of this website, for links that search engines and other apps keep. Netlify gives the main address
 * in `URL`, also to test versions, so those never call themselves the real website.
 */
export const siteOrigin = (url: URL) => (process.env.PUBLIC_SITE_URL || process.env.URL || '').trim().replace(/\/+$/, '') || url.origin;
