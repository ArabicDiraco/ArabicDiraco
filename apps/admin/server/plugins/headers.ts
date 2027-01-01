import { createHash } from 'node:crypto';
import { getRequestURL, setResponseHeader, setResponseHeaders } from 'h3';

/** What Admin never asks a computer for. Passkeys are the one thing it does need. */
const FEATURES = [
  ...['camera', 'microphone', 'geolocation', 'payment', 'usb', 'serial', 'hid', 'bluetooth', 'midi', 'display-capture', 'browsing-topics'].map((name) => `${name}=()`),
  'publickey-credentials-get=(self)', 'publickey-credentials-create=(self)'
].join(', ');

/** Only scripts of our own run. Nuxt puts two small ones in the page itself, and those are let in by what is in them. */
function policyFor(html: string, secure: boolean): string {
  const inline = [...html.matchAll(/<script(?![^>]*\ssrc=)([^>]*)>([\s\S]*?)<\/script>/gi)].filter(([, attrs]) => !/type="application\/(?:ld\+)?json"/i.test(attrs!));
  const hashes = inline.map(([, , code]) => `'sha256-${createHash('sha256').update(code!).digest('base64')}'`);
  return [
    "default-src 'none'",
    `script-src 'self' ${hashes.join(' ')}`.trim(),
    "style-src 'self' 'unsafe-inline'",
    // Pictures and sound are on the websites that Admin takes care of.
    `img-src 'self' data: blob: https:${secure ? '' : ' http:'}`,
    `media-src 'self' blob: https:${secure ? '' : ' http:'}`,
    "font-src 'self' data:",
    "connect-src 'self'",
    "manifest-src 'self'",
    "form-action 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    "frame-ancestors 'none'"
  ].join('; ');
}

export default defineNitroPlugin((nitro) => {
  nitro.hooks.hook('request', (event) => {
    setResponseHeaders(event, {
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'DENY',
      'referrer-policy': 'same-origin',
      'permissions-policy': FEATURES,
      'cross-origin-opener-policy': 'same-origin',
      'cross-origin-resource-policy': 'same-origin',
      'x-robots-tag': 'noindex, nofollow',
      // For everything that isn't a page. Pages get their own below.
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'"
    });
    if (originOf(event).startsWith('https://')) setResponseHeader(event, 'strict-transport-security', 'max-age=31536000');
    // Scripts and pictures of ours may be kept. What is about customers may not, also not for the back button after signing out.
    if (!/^\/(?:_nuxt|brand)\/|\.(?:ico|png|svg)$/.test(getRequestURL(event).pathname)) setResponseHeader(event, 'cache-control', 'no-store');
  });
  if (import.meta.dev) return;
  nitro.hooks.hook('render:html', (html, { event }) => {
    const page = [...html.head, ...html.bodyPrepend, ...html.bodyAppend].join('\n');
    setResponseHeader(event, 'content-security-policy', policyFor(page, originOf(event).startsWith('https://')));
  });
  nitro.hooks.hook('render:response', (response) => {
    if (response.headers) delete response.headers['x-powered-by'];
  });
});
