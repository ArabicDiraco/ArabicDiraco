/** Where to go after signing in. The address in the link can be anybody's, so only a page of Admin itself counts. */
export function safePath(value: unknown): string {
  if (typeof value !== 'string') return '/';
  // eslint-disable-next-line no-control-regex
  if (!/^\/(?![/\\])/.test(value) || /[\\\x00-\x1f\x7f]/.test(value) || /^\/(?:login|install)(?:[/?#]|$)/.test(value)) return '/';
  return value;
}
