import { tx } from '$lib/i18n';

export interface Speed { down: number; downUnit: number; up: number; upUnit: number }
/** How the network counts: 1 is Kbps, 2 is Mbps, 3 is Gbps. */
const UNITS = ['', tx('{n} Kbps'), tx('{n} Mbps'), tx('{n} Gbps')];

type Say = (key: string, params?: Record<string, string | number>) => string;
/** “300 Mbps”, in the page's language. */
export const fast = (say: Say, n: number, unit: number): string => say(UNITS[unit] ?? UNITS[2], { n });
/** “Up to 300 Mbps down and 50 Mbps up”. */
export const speedLine = (say: Say, s: Speed): string => say('Up to {down} down and {up} up', { down: fast(say, s.down, s.downUnit), up: fast(say, s.up, s.upUnit) });
tx('Up to {down} down and {up} up');
