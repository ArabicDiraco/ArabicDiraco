import type { LayoutServerLoad } from './$types';
import { content, siteKeyOf } from '$lib/server/api';

/** The product found for this host (by the hook), and its website's menu and footer when it uses the content module. */
export const load: LayoutServerLoad = async ({ locals, fetch }) => {
  const product = locals.product;
  const siteKey = siteKeyOf(product);
  let site = null;
  if (siteKey) {
    try {
      site = await content.site(siteKey, locals.lang, fetch);
    } catch (err) {
      console.error(`Website "${siteKey}" could not be loaded: ${(err as Error).message}`);
    }
  }
  const s = product.settings ?? {};
  const str = (v: unknown) => (typeof v === 'string' && v ? v : null);
  return {
    lang: locals.lang,
    product: product.product,
    primaryHost: product.primaryHost,
    settings: {
      seoTitle: str(s.seoTitle),
      seoDescription: str(s.seoDescription),
      ogImageUrl: str(s.ogImageUrl),
      supportEmail: str(s.supportEmail),
      supportPhone: str(s.supportPhone),
      analyticsProvider: str(s.analyticsProvider),
      analyticsId: str(s.analyticsId)
    },
    site
  };
};
