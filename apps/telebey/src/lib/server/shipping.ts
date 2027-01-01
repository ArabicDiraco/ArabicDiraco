import type { Shipping } from './telebeyStore';

/** What we need to send something, what it is called when it is missing, and how long it can be. */
export const SHIPPING: Record<keyof Shipping, [string, number]> = {
  name: ['name', 100],
  phone: ['phone number', 40],
  address: ['address', 300],
  city: ['city', 100],
  postcode: ['', 20], // not every country has one
  country: ['country', 60]
};

export function readShipping(raw: unknown): Shipping {
  const input = (raw ?? {}) as Record<string, unknown>;
  const out = {} as Shipping;
  for (const [key, [label, max]] of Object.entries(SHIPPING) as [keyof Shipping, [string, number]][]) {
    out[key] = String(input[key] ?? '').trim().slice(0, max);
    if (label && !out[key]) throw new Error(`Enter the ${label} for delivery.`);
  }
  return out;
}
