/**
 * Telebey Global Product Catalog — Complete Category Taxonomy, Brands, Markets & Languages
 */

export interface CategoryDef {
  slug: string;
  name: string;
  department: 'ELECTRONICS' | 'AUDIO' | 'ACCESSORIES' | 'CONNECTIVITY' | 'SMART_HOME' | 'GAMING';
  storefrontGroup: 'smartphones' | 'audio' | 'tablets' | 'smartwatches' | 'computers' | 'accessories' | 'networking' | 'gaming' | 'smart-home';
  parentSlug: string | null;
  sortOrder: number;
}

export interface StorefrontCategoryGroup {
  slug: 'smartphones' | 'audio' | 'tablets' | 'smartwatches' | 'computers' | 'accessories' | 'networking' | 'gaming' | 'smart-home';
  name: string;
  description: string;
  sortOrder: number;
}

export const STOREFRONT_CATEGORY_GROUPS: ReadonlyArray<StorefrontCategoryGroup> = [
  { slug: 'smartphones', name: 'Smartphones', description: '5G & eSIM-ready smartphones from Apple, Samsung, Google, Xiaomi, OnePlus and more.', sortOrder: 1 },
  { slug: 'audio', name: 'Audio', description: 'Noise-cancelling headphones, wireless earbuds, and portable Bluetooth speakers.', sortOrder: 2 },
  { slug: 'tablets', name: 'Tablets', description: 'Wi-Fi and 5G tablets for work, study, and travel.', sortOrder: 3 },
  { slug: 'smartwatches', name: 'Smartwatches', description: 'Connected smartwatches, fitness wearables, and smart rings.', sortOrder: 4 },
  { slug: 'computers', name: 'Computers', description: 'MacBook, Windows laptops, desktop PCs, monitors, SSDs, and peripherals.', sortOrder: 5 },
  { slug: 'accessories', name: 'Accessories', description: 'Fast chargers, USB-C & Lightning cables, power banks, cases, and wireless chargers.', sortOrder: 6 },
  { slug: 'networking', name: 'Networking', description: '5G & 4G routers, Wi-Fi 6 mesh systems, mobile hotspots, modems, and SIM gear.', sortOrder: 7 },
  { slug: 'gaming', name: 'Gaming', description: 'PlayStation, Xbox, Nintendo consoles, controllers, and gaming accessories.', sortOrder: 8 },
  { slug: 'smart-home', name: 'Smart Home', description: 'Indoor & outdoor security cameras, smart speakers, lighting, plugs, and hubs.', sortOrder: 9 }
];

export const CATALOG_CATEGORIES: ReadonlyArray<CategoryDef> = [
  // SMARTPHONES
  { slug: 'smartphones', name: 'Smartphones', department: 'ELECTRONICS', storefrontGroup: 'smartphones', parentSlug: null, sortOrder: 10 },
  { slug: 'apple-iphone', name: 'Apple iPhone', department: 'ELECTRONICS', storefrontGroup: 'smartphones', parentSlug: 'smartphones', sortOrder: 11 },
  { slug: 'samsung-galaxy', name: 'Samsung Galaxy', department: 'ELECTRONICS', storefrontGroup: 'smartphones', parentSlug: 'smartphones', sortOrder: 12 },
  { slug: 'google-pixel', name: 'Google Pixel', department: 'ELECTRONICS', storefrontGroup: 'smartphones', parentSlug: 'smartphones', sortOrder: 13 },
  { slug: 'xiaomi', name: 'Xiaomi', department: 'ELECTRONICS', storefrontGroup: 'smartphones', parentSlug: 'smartphones', sortOrder: 14 },
  { slug: 'oneplus', name: 'OnePlus', department: 'ELECTRONICS', storefrontGroup: 'smartphones', parentSlug: 'smartphones', sortOrder: 15 },
  { slug: 'other-smartphones', name: 'Other Smartphones', department: 'ELECTRONICS', storefrontGroup: 'smartphones', parentSlug: 'smartphones', sortOrder: 16 },

  // TABLETS
  { slug: 'tablets', name: 'Tablets', department: 'ELECTRONICS', storefrontGroup: 'tablets', parentSlug: null, sortOrder: 20 },
  { slug: 'apple-ipad', name: 'Apple iPad', department: 'ELECTRONICS', storefrontGroup: 'tablets', parentSlug: 'tablets', sortOrder: 21 },
  { slug: 'samsung-galaxy-tab', name: 'Samsung Galaxy Tab', department: 'ELECTRONICS', storefrontGroup: 'tablets', parentSlug: 'tablets', sortOrder: 22 },
  { slug: 'lenovo-tablets', name: 'Lenovo Tablets', department: 'ELECTRONICS', storefrontGroup: 'tablets', parentSlug: 'tablets', sortOrder: 23 },
  { slug: 'other-tablets', name: 'Other Tablets', department: 'ELECTRONICS', storefrontGroup: 'tablets', parentSlug: 'tablets', sortOrder: 24 },

  // COMPUTERS
  { slug: 'computers', name: 'Computers', department: 'ELECTRONICS', storefrontGroup: 'computers', parentSlug: null, sortOrder: 25 },
  { slug: 'macbook', name: 'MacBook', department: 'ELECTRONICS', storefrontGroup: 'computers', parentSlug: 'computers', sortOrder: 26 },
  { slug: 'laptops', name: 'Windows Laptops', department: 'ELECTRONICS', storefrontGroup: 'computers', parentSlug: 'computers', sortOrder: 27 },
  { slug: 'desktop-computers', name: 'Desktop Computers', department: 'ELECTRONICS', storefrontGroup: 'computers', parentSlug: 'computers', sortOrder: 28 },
  { slug: 'computer-accessories', name: 'Computer Accessories', department: 'ELECTRONICS', storefrontGroup: 'computers', parentSlug: 'computers', sortOrder: 29 },

  // SMARTWATCHES
  { slug: 'smartwatches', name: 'Smartwatches', department: 'ELECTRONICS', storefrontGroup: 'smartwatches', parentSlug: null, sortOrder: 30 },
  { slug: 'apple-watch', name: 'Apple Watch', department: 'ELECTRONICS', storefrontGroup: 'smartwatches', parentSlug: 'smartwatches', sortOrder: 31 },
  { slug: 'samsung-galaxy-watch', name: 'Samsung Galaxy Watch', department: 'ELECTRONICS', storefrontGroup: 'smartwatches', parentSlug: 'smartwatches', sortOrder: 32 },
  { slug: 'garmin-watches', name: 'Garmin', department: 'ELECTRONICS', storefrontGroup: 'smartwatches', parentSlug: 'smartwatches', sortOrder: 33 },
  { slug: 'huawei-watches', name: 'Huawei', department: 'ELECTRONICS', storefrontGroup: 'smartwatches', parentSlug: 'smartwatches', sortOrder: 34 },
  { slug: 'smart-rings', name: 'Smart Rings', department: 'ELECTRONICS', storefrontGroup: 'smartwatches', parentSlug: 'smartwatches', sortOrder: 35 },

  // GAMING
  { slug: 'gaming-consoles', name: 'Gaming Consoles', department: 'GAMING', storefrontGroup: 'gaming', parentSlug: null, sortOrder: 36 },
  { slug: 'playstation', name: 'PlayStation', department: 'GAMING', storefrontGroup: 'gaming', parentSlug: 'gaming-consoles', sortOrder: 37 },
  { slug: 'xbox', name: 'Xbox', department: 'GAMING', storefrontGroup: 'gaming', parentSlug: 'gaming-consoles', sortOrder: 38 },
  { slug: 'nintendo', name: 'Nintendo', department: 'GAMING', storefrontGroup: 'gaming', parentSlug: 'gaming-consoles', sortOrder: 39 },
  { slug: 'gaming-accessories', name: 'Gaming Accessories', department: 'GAMING', storefrontGroup: 'gaming', parentSlug: 'gaming-consoles', sortOrder: 40 },

  // AUDIO
  { slug: 'apple-airpods', name: 'Apple AirPods', department: 'AUDIO', storefrontGroup: 'audio', parentSlug: 'wireless-earbuds', sortOrder: 41 },
  { slug: 'samsung-galaxy-buds', name: 'Samsung Galaxy Buds', department: 'AUDIO', storefrontGroup: 'audio', parentSlug: 'wireless-earbuds', sortOrder: 42 },
  { slug: 'sony-headphones', name: 'Sony Headphones', department: 'AUDIO', storefrontGroup: 'audio', parentSlug: 'headphones', sortOrder: 43 },
  { slug: 'jbl', name: 'JBL', department: 'AUDIO', storefrontGroup: 'audio', parentSlug: null, sortOrder: 44 },
  { slug: 'bose', name: 'Bose', department: 'AUDIO', storefrontGroup: 'audio', parentSlug: null, sortOrder: 45 },
  { slug: 'headphones', name: 'Headphones', department: 'AUDIO', storefrontGroup: 'audio', parentSlug: null, sortOrder: 46 },
  { slug: 'wireless-earbuds', name: 'Wireless Earbuds', department: 'AUDIO', storefrontGroup: 'audio', parentSlug: null, sortOrder: 47 },
  { slug: 'bluetooth-speakers', name: 'Bluetooth Speakers', department: 'AUDIO', storefrontGroup: 'audio', parentSlug: null, sortOrder: 48 },
  { slug: 'microphones', name: 'Microphones', department: 'AUDIO', storefrontGroup: 'audio', parentSlug: null, sortOrder: 49 },

  // ACCESSORIES
  { slug: 'phone-cases', name: 'Phone Cases', department: 'ACCESSORIES', storefrontGroup: 'accessories', parentSlug: null, sortOrder: 50 },
  { slug: 'screen-protectors', name: 'Screen Protectors', department: 'ACCESSORIES', storefrontGroup: 'accessories', parentSlug: null, sortOrder: 51 },
  { slug: 'chargers', name: 'Chargers', department: 'ACCESSORIES', storefrontGroup: 'accessories', parentSlug: null, sortOrder: 52 },
  { slug: 'usb-c-cables', name: 'USB-C Cables', department: 'ACCESSORIES', storefrontGroup: 'accessories', parentSlug: null, sortOrder: 53 },
  { slug: 'lightning-cables', name: 'Lightning Cables', department: 'ACCESSORIES', storefrontGroup: 'accessories', parentSlug: null, sortOrder: 54 },
  { slug: 'power-banks', name: 'Power Banks', department: 'ACCESSORIES', storefrontGroup: 'accessories', parentSlug: null, sortOrder: 55 },
  { slug: 'wireless-chargers', name: 'Wireless Chargers', department: 'ACCESSORIES', storefrontGroup: 'accessories', parentSlug: null, sortOrder: 56 },
  { slug: 'adapters', name: 'Adapters', department: 'ACCESSORIES', storefrontGroup: 'accessories', parentSlug: null, sortOrder: 57 },
  { slug: 'car-chargers', name: 'Car Chargers', department: 'ACCESSORIES', storefrontGroup: 'accessories', parentSlug: null, sortOrder: 58 },

  // NETWORKING / CONNECTIVITY
  { slug: '4g-routers', name: '4G Routers', department: 'CONNECTIVITY', storefrontGroup: 'networking', parentSlug: null, sortOrder: 60 },
  { slug: '5g-routers', name: '5G Routers', department: 'CONNECTIVITY', storefrontGroup: 'networking', parentSlug: null, sortOrder: 61 },
  { slug: 'mobile-hotspots', name: 'Mobile Hotspots', department: 'CONNECTIVITY', storefrontGroup: 'networking', parentSlug: null, sortOrder: 62 },
  { slug: 'wifi-routers', name: 'WiFi Routers', department: 'CONNECTIVITY', storefrontGroup: 'networking', parentSlug: null, sortOrder: 63 },
  { slug: 'modems', name: 'Modems', department: 'CONNECTIVITY', storefrontGroup: 'networking', parentSlug: null, sortOrder: 64 },
  { slug: 'network-equipment', name: 'Network Equipment', department: 'CONNECTIVITY', storefrontGroup: 'networking', parentSlug: null, sortOrder: 65 },
  { slug: 'sim-accessories', name: 'SIM Accessories', department: 'CONNECTIVITY', storefrontGroup: 'networking', parentSlug: null, sortOrder: 66 },
  { slug: 'esim-compatible-devices', name: 'eSIM-Compatible Devices', department: 'CONNECTIVITY', storefrontGroup: 'networking', parentSlug: null, sortOrder: 67 },

  // SMART HOME
  { slug: 'smart-cameras', name: 'Smart Cameras', department: 'SMART_HOME', storefrontGroup: 'smart-home', parentSlug: null, sortOrder: 70 },
  { slug: 'smart-speakers', name: 'Smart Speakers', department: 'SMART_HOME', storefrontGroup: 'smart-home', parentSlug: null, sortOrder: 71 },
  { slug: 'smart-displays', name: 'Smart Displays', department: 'SMART_HOME', storefrontGroup: 'smart-home', parentSlug: null, sortOrder: 72 },
  { slug: 'smart-home-hubs', name: 'Smart Home Hubs', department: 'SMART_HOME', storefrontGroup: 'smart-home', parentSlug: null, sortOrder: 73 },
  { slug: 'smart-lighting', name: 'Smart Lighting', department: 'SMART_HOME', storefrontGroup: 'smart-home', parentSlug: null, sortOrder: 74 },
  { slug: 'security-devices', name: 'Security Devices', department: 'SMART_HOME', storefrontGroup: 'smart-home', parentSlug: null, sortOrder: 75 }
];

export function storefrontGroupForCategory(categorySlug: string): StorefrontCategoryGroup['slug'] {
  const found = CATALOG_CATEGORIES.find((c) => c.slug === categorySlug);
  return found?.storefrontGroup ?? 'smartphones';
}

export const MANUFACTURER_BRANDS = [
  'Telebey',
  'Apple',
  'Samsung',
  'Google',
  'Sony',
  'Xiaomi',
  'OnePlus',
  'Lenovo',
  'HP',
  'Dell',
  'ASUS',
  'JBL',
  'Bose',
  'Garmin',
  'Huawei',
  'TP-Link',
  'Anker',
  'Netgear',
  'Philips',
  'Logitech',
  'Nintendo',
  'Microsoft'
] as const;

export interface MarketDefinition {
  countryCode: string;
  countryName: string;
  currency: 'SAR' | 'AED' | 'EUR' | 'GBP' | 'USD';
  defaultVatPct: number;
  defaultLanguage: 'en' | 'ar' | 'nl' | 'fr' | 'de' | 'es';
  regulatoryAuthority: string;
}

export const GLOBAL_MARKETS: ReadonlyArray<MarketDefinition> = [
  { countryCode: 'SA', countryName: 'Saudi Arabia', currency: 'SAR', defaultVatPct: 15, defaultLanguage: 'ar', regulatoryAuthority: 'CST / SASO' },
  { countryCode: 'AE', countryName: 'United Arab Emirates', currency: 'AED', defaultVatPct: 5, defaultLanguage: 'ar', regulatoryAuthority: 'TDRA' },
  { countryCode: 'NL', countryName: 'Netherlands (EU)', currency: 'EUR', defaultVatPct: 21, defaultLanguage: 'nl', regulatoryAuthority: 'CE / RDI' },
  { countryCode: 'DE', countryName: 'Germany (EU)', currency: 'EUR', defaultVatPct: 19, defaultLanguage: 'de', regulatoryAuthority: 'CE / BNetzA' },
  { countryCode: 'FR', countryName: 'France (EU)', currency: 'EUR', defaultVatPct: 20, defaultLanguage: 'fr', regulatoryAuthority: 'CE / ANFR' },
  { countryCode: 'ES', countryName: 'Spain (EU)', currency: 'EUR', defaultVatPct: 21, defaultLanguage: 'es', regulatoryAuthority: 'CE' },
  { countryCode: 'GB', countryName: 'United Kingdom', currency: 'GBP', defaultVatPct: 20, defaultLanguage: 'en', regulatoryAuthority: 'UKCA / Ofcom' },
  { countryCode: 'US', countryName: 'United States', currency: 'USD', defaultVatPct: 0, defaultLanguage: 'en', regulatoryAuthority: 'FCC' }
];

export const SUPPORTED_LANGUAGES = ['en', 'ar', 'nl', 'fr', 'de', 'es'] as const;

export function classifyTelebeyCategory(input: { brand?: string; name?: string; sourceCategory?: string; explicitSlug?: string }): string {
  const explicit = String(input.explicitSlug || '').trim().toLowerCase();
  if (CATALOG_CATEGORIES.some((c) => c.slug === explicit)) return explicit;

  const text = `${input.brand || ''} ${input.name || ''} ${input.sourceCategory || ''}`.toLowerCase();
  if (text.includes('iphone')) return 'apple-iphone';
  if (text.includes('galaxy buds')) return 'samsung-galaxy-buds';
  if (text.includes('galaxy watch') || text.includes('apple watch') || text.includes('smartwatch') || text.includes('garmin')) return 'smartwatches';
  if (text.includes('galaxy ring') || text.includes('smart ring')) return 'smart-rings';
  if (text.includes('galaxy tab') || text.includes('ipad') || text.includes('tablet')) return 'tablets';
  if (text.includes('galaxy') && (text.includes('phone') || text.includes('5g') || /s2[0-9]|z fold|z flip|a5[0-9]/.test(text))) return 'samsung-galaxy';
  if (text.includes('pixel') && !text.includes('buds') && !text.includes('watch')) return 'google-pixel';
  if (text.includes('xiaomi') || text.includes('redmi') || text.includes('poco')) return 'xiaomi';
  if (text.includes('oneplus')) return 'oneplus';
  if (text.includes('airpods')) return 'apple-airpods';
  if (text.includes('sony') && (text.includes('headphone') || text.includes('wh-1000') || text.includes('wf-1000'))) return 'sony-headphones';
  if (text.includes('jbl')) return 'jbl';
  if (text.includes('bose')) return 'bose';
  if (text.includes('earbud') || text.includes('in-ear')) return 'wireless-earbuds';
  if (text.includes('bluetooth speaker') || text.includes('portable speaker')) return 'bluetooth-speakers';
  if (text.includes('microphone') || text.includes('mic ')) return 'microphones';
  if (text.includes('5g') && text.includes('router')) return '5g-routers';
  if (text.includes('4g') && text.includes('router')) return '4g-routers';
  if (text.includes('hotspot') || text.includes('mifi')) return 'mobile-hotspots';
  if (text.includes('router') || text.includes('archer') || text.includes('deco') || text.includes('mesh') || text.includes('wi-fi')) return 'wifi-routers';
  if (text.includes('modem')) return 'modems';
  if (text.includes('switch') || text.includes('access point') || text.includes('ethernet')) return 'network-equipment';
  if (text.includes('laptop') || text.includes('macbook') || text.includes('thinkpad') || text.includes('notebook') || text.includes('elitebook') || text.includes('xps')) return 'laptops';
  if (text.includes('desktop') || text.includes('imac') || text.includes('mac mini') || text.includes('workstation')) return 'desktop-computers';
  if (text.includes('playstation') || text.includes('xbox') || text.includes('nintendo') || text.includes('console')) return 'gaming-consoles';
  if (text.includes('power bank') || text.includes('powerbank') || text.includes('portable charger')) return 'power-banks';
  if (text.includes('wireless charger') || text.includes('magsafe charger')) return 'wireless-chargers';
  if (text.includes('car charger')) return 'car-chargers';
  if (text.includes('usb-c') && text.includes('cable')) return 'usb-c-cables';
  if (text.includes('lightning') && text.includes('cable')) return 'lightning-cables';
  if (text.includes('charger') || text.includes('gan ')) return 'chargers';
  if (text.includes('adapter') || text.includes('dongle') || text.includes('hub')) return 'adapters';
  if (text.includes('screen protector') || text.includes('tempered glass')) return 'screen-protectors';
  if (text.includes('case') || text.includes('cover')) return 'phone-cases';
  if (text.includes('camera') && (text.includes('smart') || text.includes('security') || text.includes('indoor') || text.includes('outdoor'))) return 'smart-cameras';
  if (text.includes('smart speaker') || text.includes('homepod') || text.includes('echo')) return 'smart-speakers';
  if (text.includes('smart display') || text.includes('nest hub')) return 'smart-displays';
  if (text.includes('hue') || text.includes('smart light') || text.includes('bulb')) return 'smart-lighting';
  if (text.includes('security') || text.includes('doorbell') || text.includes('alarm')) return 'security-devices';
  if (text.includes('smartphone') || text.includes('mobile phone')) return 'smartphones';
  return 'network-equipment';
}

export function mapToShopCategory(categorySlug: string): string {
  const cat = CATALOG_CATEGORIES.find((c) => c.slug === categorySlug);
  if (!cat) return 'Accessories';
  if (cat.department === 'CONNECTIVITY') return 'Routers';
  if (['smartphones', 'apple-iphone', 'samsung-galaxy', 'google-pixel', 'xiaomi', 'oneplus', 'tablets', 'laptops', 'smartwatches'].includes(cat.slug)) {
    return 'Smartphones';
  }
  return 'Accessories';
}
