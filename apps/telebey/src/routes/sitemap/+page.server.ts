import type { PageServerLoad } from './$types';
import { slugOf } from '$lib/countries';
import { listStorefrontBrandSummary, listStorefrontCategorySummary, listStorefrontProducts } from '$lib/server/catalog/storefront';
import { listCountries } from '$lib/server/telebeySiteStore';

export const load: PageServerLoad = async () => {
  const [countries, products, categorySummary, brands] = await Promise.all([
    listCountries(false),
    listStorefrontProducts(),
    listStorefrontCategorySummary(),
    listStorefrontBrandSummary()
  ]);

  return {
    corePages: [
      { label: 'Home', href: '/' },
      { label: 'Mobile & eSIM Plans', href: '/plans' },
      { label: 'eSIM Setup & Guide', href: '/esim' },
      { label: 'Activate / Bring Your Phone', href: '/activate' },
      { label: 'HomeNet 5G Internet', href: '/homenet' },
      { label: 'Telebey Cloud', href: '/cloud' },
      { label: 'AUTHENTIC Sign-In App', href: '/authic' },
      { label: 'Telebey Business', href: '/business' },
      { label: 'Shop Electronics & Devices', href: '/shop' },
      { label: 'All Categories', href: '/categories' },
      { label: 'All Brands', href: '/brands' },
      { label: 'Community Forum', href: '/community' },
      { label: 'Find a Store', href: '/find-store' },
      { label: 'Telebey iPhone & Android App', href: '/app' },
      { label: 'Stickers', href: '/stickers' },
      { label: 'Help Center', href: '/help' },
      { label: 'Contact & Support', href: '/mail' },
      { label: 'About Telebey', href: '/about' }
    ],
    legalPages: [
      { label: 'Legal Notice', href: '/legal' },
      { label: 'Terms of Service', href: '/terms' },
      { label: 'Privacy Policy', href: '/privacy' },
      { label: 'Cookie Policy', href: '/cookies' },
      { label: 'Open-Source Licences', href: '/license' }
    ],
    categoryGroups: categorySummary.groups,
    brands,
    products: products.map((p) => ({
      name: p.name,
      brandName: p.brandName,
      href: p.productPath,
      commercialReady: p.commercialReady
    })),
    countries: Array.from(new Map(countries.map((c) => [slugOf(c.name), { name: c.name, flag: c.flag, href: `/countries/${slugOf(c.name)}` }])).values())
  };
};
