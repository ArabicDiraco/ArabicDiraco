/** Helpers for CrypterChat management pages in Diraco Admin. */
export const useCrypterChat = () => {
  const site = String(useRuntimeConfig().public.crypterchatUrl || 'http://localhost:3007').replace(/\/+$/, '');

  const problem = (e: any): string =>
    e?.data?.error || e?.data?.data?.error || e?.data?.message || 'This did not work. Please try again.';

  return { site, problem };
};
