import type { LayoutServerLoad } from './$types';
import { content, navigation, siteKeyOf } from '$lib/server/api';

/**
 * The product found for this host (by the hook), its website (content module) and the menu bar and footer shared by
 * every DIRACO website, without the links an administrator hid on this product.
 */
export const load: LayoutServerLoad = async ({ locals, fetch }) => {
  const product = locals.product;
  const siteKey = siteKeyOf(product);
  const loadSite = async () => {
    if (!siteKey) return null;
    try {
      return await content.site(siteKey, locals.lang, fetch);
    } catch (err) {
      console.error(`Website "${siteKey}" could not be loaded: ${(err as Error).message}`);
      return null;
    }
  };
  const [site, shared] = await Promise.all([loadSite(), navigation.forSite(product.product.key, locals.lang)]);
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
    site,
    navigation: shared
  };
};
