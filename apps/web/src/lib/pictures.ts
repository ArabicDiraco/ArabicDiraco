/**
 * Netlify makes a small picture of a big one that is on this website, in the lightest format a browser knows. On another
 * server the picture itself is used. `__NETLIFY__` is filled in when the website is built (vite.config.ts).
 */
export function small(path: string, width: number): string {
  return __NETLIFY__ && path.startsWith('/') ? `/.netlify/images?url=${encodeURIComponent(path)}&w=${width}` : path;
}
