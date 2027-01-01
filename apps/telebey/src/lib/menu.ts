import { tx } from '$lib/i18n';

/** The parts of Telebey, each with its own sticker. The phone menu and the home page show the same list. */
export const PLACES = [
  { label: tx('Plans'), href: '/plans', sticker: 'full-bars' },
  { label: tx('Shop'), href: '/shop', sticker: 'call-me' },
  { label: tx('Bring Your Phone'), href: '/activate', sticker: 'hello' },
  { label: tx('HomeNet'), href: '/homenet', sticker: 'wifi-up' },
  { label: tx('Business'), href: '/business', sticker: 'paid' },
  { label: tx('Community'), href: '/community', sticker: 'typing' },
  { label: tx('Support'), href: '/help', sticker: 'love' },
  { label: tx('Get the app'), href: '/app', sticker: 'yalla' }
];
