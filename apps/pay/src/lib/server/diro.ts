import { env } from '$env/dynamic/private';

/**
 * Diraco Diro, the checkout: customers pay payment links and QR codes there (repository ArabicDiraco/DiracoDiro).
 * Diraco Pay only makes the links; every link and QR code points to `${diroUrl()}/l/{code}`.
 */
export const diroUrl = () => (env.DIRO_URL || process.env.DIRO_URL || 'https://diro.diraco.com').replace(/\/+$/, '');
export const payUrl = (code: string) => `${diroUrl()}/l/${encodeURIComponent(code)}`;
