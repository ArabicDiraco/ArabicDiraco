export type Bilingual = { en: string; ar: string };

/** Addresses, photos and errors for the HomeNet pages. */
export const useHomeNet = () => {
  const site = String(useRuntimeConfig().public.homenetUrl).replace(/\/+$/, '');

  /** Photos are stored as addresses on the HomeNet site. */
  const photo = (src?: string) => (!src ? '' : /^https?:/i.test(src) ? src : `${site}${src}`);

  const problem = (e: any): string =>
    e?.data?.error || e?.data?.data?.error || e?.data?.message || 'This did not work. Please try again.';

  const upload = async (files: File[]): Promise<string[]> => {
    const body = new FormData();
    for (const file of files) body.append('photos', file);
    return (await $fetch<{ urls: string[] }>('/api/homenet/photos', { method: 'POST', body })).urls;
  };

  return { site, photo, problem, upload };
};
