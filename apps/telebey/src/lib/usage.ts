import { derived } from 'svelte/store';
import { lang } from './i18n';

export interface UsageDay { simId: string; day: string; country: string; usedMb: number }
export type Period = 'day' | 'week' | 'month';

export const gb = (mb: number) => (mb / 1024).toFixed(1).replace(/\.0$/, '');
export const amount = (mb: number) => (mb >= 1024 ? `${gb(mb)} GB` : `${mb} MB`);
export const daysLeft = (iso: string, now = Date.now()) => Math.max(0, Math.ceil((Date.parse(iso) - now) / 86_400_000));

const iso = (d: Date) => d.toISOString().slice(0, 10);
const HOW_MANY: Record<Period, number> = { day: 30, week: 12, month: 12 };

function startOf(day: string, period: Period): string {
  const d = new Date(`${day}T00:00:00Z`);
  if (period === 'week') d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); // Monday
  if (period === 'month') d.setUTCDate(1);
  return iso(d);
}

/** The last 30 days, 12 weeks or 12 months, oldest first, with 0 where nothing was measured. */
export function buckets(items: UsageDay[], period: Period, today = iso(new Date())): { start: string; usedMb: number }[] {
  const sums = new Map<string, number>();
  for (const i of items) {
    const start = startOf(i.day, period);
    sums.set(start, (sums.get(start) ?? 0) + i.usedMb);
  }
  const first = new Date(`${startOf(today, period)}T00:00:00Z`);
  return Array.from({ length: HOW_MANY[period] }, (_, n) => {
    const back = HOW_MANY[period] - 1 - n;
    const d = new Date(first);
    if (period === 'month') d.setUTCMonth(d.getUTCMonth() - back);
    else d.setUTCDate(d.getUTCDate() - back * (period === 'week' ? 7 : 1));
    return { start: iso(d), usedMb: sums.get(iso(d)) ?? 0 };
  });
}

/** The first round number at or above `n`, that halves nicely. */
export function niceTop(n: number): number {
  if (n <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(n));
  return [1, 2, 4, 5, 10].map((m) => m * power).find((v) => v >= n)!;
}

/** “12 minutes ago”, in the page's language. */
export const ago = derived(lang, ($lang) => {
  const format = new Intl.RelativeTimeFormat($lang === 'ar' ? 'ar-u-nu-latn' : 'en', { numeric: 'auto' });
  return (when: string) => {
    const minutes = Math.min(0, Math.round((Date.parse(when) - Date.now()) / 60_000));
    if (minutes > -60) return format.format(minutes, 'minute');
    if (minutes > -1440) return format.format(Math.round(minutes / 60), 'hour');
    return format.format(Math.round(minutes / 1440), 'day');
  };
});
