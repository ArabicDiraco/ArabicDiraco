import type { Lang } from '$lib/i18n';

const locale = (lang: Lang) => (lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB');

/** Dubai time, so the server and every browser write the same text. */
export function formatMoment(iso: string, lang: Lang): string {
  return new Date(iso).toLocaleString(locale(lang), {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Dubai'
  });
}

export function formatDay(iso: string, lang: Lang): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(locale(lang), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Dubai' });
}
