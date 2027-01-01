import type { LayoutLoad } from './$types';

// Arabic is a separate download, so English visitors don't carry it.
export const load: LayoutLoad = async ({ data }) => {
  const dict: Record<string, string> = data.lang === 'ar' ? (await import('$lib/i18n/ar.json')).default : {};
  return { ...data, dict };
};
