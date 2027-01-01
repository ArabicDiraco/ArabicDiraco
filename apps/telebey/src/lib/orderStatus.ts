import { tx } from './i18n';

/** What customers read for each order status. Bills and Orders share it. */
export const ORDER_STATUS: Record<string, string> = {
  processing: tx('Waiting for payment'),
  paid: tx('Paid, getting it ready'),
  fulfilled: tx('Done'),
  cancelled: tx('Cancelled')
};

/** What customers read for each line status. */
export const LINE_STATUS: Record<string, string> = {
  assigned: tx('Not switched on'),
  pending: tx('Switching on'),
  active: tx('Active'),
  blocked: tx('Blocked')
};
