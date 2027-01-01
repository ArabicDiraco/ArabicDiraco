/** APP_STORE_URL, once the iPhone app is published. Anything that isn't an App Store address is ignored. */
export function appStoreUrl(): string {
  const url = (process.env.APP_STORE_URL ?? '').trim();
  return /^https:\/\/apps\.apple\.com\/\S+$/.test(url) ? url : '';
}
