import { tx } from '$lib/i18n';

/** Every plan keeps one colour, on whatever page it's shown. */
export const PLAN_TONES = ['yellow', 'coral', 'mint', 'blue'] as const;

export interface TelebeyPlan {
  id: string;
  code: string;
  name: string;
  price: number;
  data: string;
  description: string;
  features: string[];
  /** Data in MB, -1 for unlimited. */
  limitMb?: number;
  days?: number;
  coverage?: 'local' | 'regional' | 'global';
  countries?: string[];
  popular?: boolean;
  tone: (typeof PLAN_TONES)[number];
}

/** The price behind "from": the cheapest plan, wherever it stands in the list. */
export const lowestPrice = (plans: Pick<TelebeyPlan, 'price'>[]) => (plans.length ? Math.min(...plans.map((p) => p.price)) : null);

export interface TelebeyProduct {
  id: string;
  handle: string;
  name: string;
  description: string;
  price: number; // cents
  category: string;
  image: string;
  /** Not on sale until Admin switches it on. */
  hidden?: boolean;
}

/** What a new database starts with. After that, Admin > Mobile Plans is in charge. */
export const PLANS: (Omit<TelebeyPlan, 'tone'> & { hidden?: boolean })[] = [
  {
    id: 'plan-uae',
    code: 'uae_esim_10gb',
    name: 'UAE eSIM',
    price: 14,
    data: '10GB',
    limitMb: 10240,
    days: 30,
    coverage: 'local',
    countries: ['United Arab Emirates'],
    description: 'High-speed eSIM data across Dubai, Abu Dhabi and the UAE.',
    features: ['10GB of UAE 5G & 4G data', 'Instant QR eSIM install', '30 days validity, no contract', 'Easy top-up in your account'],
    popular: true
  },
  {
    id: 'plan-saudi',
    code: 'saudi_esim_10gb',
    name: 'Saudi Arabia eSIM',
    price: 16,
    data: '10GB',
    limitMb: 10240,
    days: 30,
    coverage: 'local',
    countries: ['Saudi Arabia'],
    description: 'Reliable travel & business eSIM across Riyadh, Jeddah, Makkah and Madinah.',
    features: ['10GB of Saudi Arabia data', 'Instant QR eSIM install', '30 days validity, no contract', 'Easy top-up in your account']
  },
  {
    id: 'plan-gcc',
    code: 'gcc_esim_15gb',
    name: 'GCC Travel eSIM',
    price: 24,
    data: '15GB',
    limitMb: 15360,
    days: 30,
    coverage: 'regional',
    countries: ['United Arab Emirates', 'Saudi Arabia', 'Qatar', 'Kuwait', 'Bahrain', 'Oman'],
    description: 'One eSIM across all six Gulf countries: UAE, Saudi Arabia, Qatar, Kuwait, Bahrain and Oman.',
    features: ['15GB across all 6 GCC countries', 'Automatic cross-border roaming', 'Instant QR eSIM install', '30 days validity, no contract']
  },
  {
    id: 'plan-europe',
    code: 'europe_esim_20gb',
    name: 'Europe Travel eSIM',
    price: 26,
    data: '20GB',
    limitMb: 20480,
    days: 30,
    coverage: 'regional',
    countries: ['United Kingdom', 'France', 'Germany', 'Netherlands', 'Spain', 'Italy', 'Switzerland', 'Austria', 'Belgium', 'Portugal', 'Greece', 'Sweden'],
    description: 'Fast travel eSIM for trips across Europe with instant QR setup before you fly.',
    features: ['20GB across Europe', 'Switch it on before you land', 'Instant QR eSIM install', '30 days validity, no contract']
  },
  {
    id: 'plan-trip',
    code: 'short_trip',
    name: 'Short Trip',
    price: 5,
    data: '1GB',
    limitMb: 1024,
    days: 7,
    coverage: 'global',
    description: 'For a weekend away, or to try Telebey first.',
    features: ['1GB of data', 'Runs for 7 days', 'Works in every country on our list', 'Switch it on before you fly']
  },
  {
    id: 'plan-starter',
    code: 'starter_plan',
    name: 'Starter Plan',
    price: 15,
    data: '5GB',
    limitMb: 5120,
    description: 'A single line for light use at home, on campus, or around town.',
    features: ['5GB of data', 'Bring your own phone', 'No contract, renew when you want']
  },
  {
    id: 'plan-traveller',
    code: 'traveller',
    name: 'Traveller',
    price: 22,
    data: '10GB',
    limitMb: 10240,
    coverage: 'global',
    description: 'Enough for maps, messages and photos on a longer trip.',
    features: ['10GB of data', 'Works in every country on our list', 'Switch it on before you fly', 'No contract, renew when you want']
  },
  {
    id: 'plan-explorer',
    code: 'explorer_plus',
    name: 'Global Explorer',
    price: 30,
    data: '20GB',
    limitMb: 20480,
    coverage: 'global',
    description: '20GB you can use at home and while you travel.',
    features: ['20GB of travel-ready data', 'Works in every country on our list', 'Switch it on before you fly', 'No contract, renew when you want']
  },
  {
    // The price is fixed and the cost is not, so this one waits until the supplier's price per GB is known.
    hidden: true,
    id: 'plan-unlimited',
    code: 'unlimited_pro',
    name: 'Unlimited Pro',
    price: 45,
    data: 'Unlimited',
    limitMb: -1,
    description: 'Full-speed data for streaming, hotspot, and a busy household.',
    features: ['Unlimited 5G data', 'Mobile hotspot included', 'Works alongside home internet', 'No contract, renew when you want']
  }
];

export const SHOP_CATEGORIES = ['All', 'Smartphones', 'Accessories', 'Plans', 'Routers'] as const;

export const SHOP_PRODUCTS: TelebeyProduct[] = [
  {
    id: 'prod_1',
    handle: 'telebey-phone-z1',
    name: 'Telebey Phone Z1',
    description: 'The ultimate 5G experience with seamless global roaming built-in.',
    price: 89900,
    category: 'Smartphones',
    image: '/products/phone-z1.svg'
  },
  {
    id: 'prod_2',
    handle: 'global-data-sim-50gb',
    name: 'Global Data SIM · 50GB',
    description: 'Prepaid 50GB data plan active in over 150 countries. No expiration.',
    price: 4500,
    category: 'Plans',
    image: '/products/data-sim.svg',
    hidden: true
  },
  {
    id: 'prod_3',
    handle: 'telebey-air-router',
    name: 'Telebey Air Router',
    description: 'Portable 5G hotspot for enterprise professionals and home offices on the go.',
    price: 19900,
    category: 'Routers',
    image: '/products/air-router.svg'
  },
  {
    id: 'prod_4',
    handle: 'magnetic-wireless-charger',
    name: 'Magnetic Wireless Charger',
    description: 'Fast-charging stand compatible with all modern Telebey 5G devices.',
    price: 3900,
    category: 'Accessories',
    image: '/products/charger.svg'
  },
  {
    id: 'prod_5',
    handle: 'telebey-pro-earbuds',
    name: 'Telebey Pro Earbuds',
    description: 'Noise-cancelling wireless audio designed for clear calls and remote meetings.',
    price: 14900,
    category: 'Accessories',
    image: '/products/earbuds.svg'
  },
  {
    id: 'prod_6',
    handle: 'unlimited-domestic-plan',
    name: 'Unlimited Domestic Plan',
    description: 'Unlimited talk, text, and 5G data within your home country.',
    price: 6000,
    category: 'Plans',
    image: '/products/unlimited-sim.svg',
    hidden: true
  }
];

export const MARQUEE_ROW_1 = [
  { name: 'United States', flag: '🇺🇸' },
  { name: 'United Kingdom', flag: '🇬🇧' },
  { name: 'Japan', flag: '🇯🇵' },
  { name: 'UAE', flag: '🇦🇪' },
  { name: 'Australia', flag: '🇦🇺' },
  { name: 'Singapore', flag: '🇸🇬' },
  { name: 'Canada', flag: '🇨🇦' },
  { name: 'Netherlands', flag: '🇳🇱' },
  { name: 'Thailand', flag: '🇹🇭' },
  { name: 'South Korea', flag: '🇰🇷' },
  { name: 'Brazil', flag: '🇧🇷' }
];

export const MARQUEE_ROW_2 = [
  { name: 'India', flag: '🇮🇳' },
  { name: 'Italy', flag: '🇮🇹' },
  { name: 'Sri Lanka', flag: '🇱🇰' },
  { name: 'South Africa', flag: '🇿🇦' },
  { name: 'China', flag: '🇨🇳' },
  { name: 'Pakistan', flag: '🇵🇰' },
  { name: 'Nepal', flag: '🇳🇵' },
  { name: 'Spain', flag: '🇪🇸' },
  { name: 'Malta', flag: '🇲🇹' },
  { name: 'France', flag: '🇫🇷' },
  { name: 'Switzerland', flag: '🇨🇭' }
];

export const MARQUEE_ROW_3 = [
  { name: 'Bangladesh', flag: '🇧🇩' },
  { name: 'Afghanistan', flag: '🇦🇫' },
  { name: 'New Zealand', flag: '🇳🇿' },
  { name: 'Saudi Arabia', flag: '🇸🇦' },
  { name: 'Oman', flag: '🇴🇲' },
  { name: 'Iraq', flag: '🇮🇶' },
  { name: 'Sweden', flag: '🇸🇪' },
  { name: 'Hungary', flag: '🇭🇺' },
  { name: 'Poland', flag: '🇵🇱' },
  { name: 'Mexico', flag: '🇲🇽' },
  { name: 'Argentina', flag: '🇦🇷' }
];

export const OPEN_SOURCE_LICENSES = [
  { name: 'SvelteKit', version: '2.x', license: 'MIT', url: 'https://kit.svelte.dev', description: tx('Web application framework powering Telebey.') },
  { name: 'NestJS', version: '10.x', license: 'MIT', url: 'https://github.com/nestjs/nest', description: tx('Progressive Node.js framework for building efficient server-side applications.') },
  { name: 'TypeORM', version: '0.3.x', license: 'MIT', url: 'https://github.com/typeorm/typeorm', description: tx('ORM for TypeScript and JavaScript with support for PostgreSQL.') },
  { name: 'Mongoose', version: '8.x', license: 'MIT', url: 'https://github.com/Automattic/mongoose', description: tx('MongoDB object modeling for Node.js, used for Open5GS integration.') },
  { name: 'Redis (ioredis)', version: '5.x', license: 'MIT', url: 'https://github.com/redis/ioredis', description: tx('High-performance Redis client for caching and session blacklisting.') },
  { name: 'CryptoJS', version: '4.x', license: 'MIT', url: 'https://github.com/brix/crypto-js', description: tx('JavaScript library for AES-256 and SHA-256 cryptographic operations.') },
  { name: 'Svelte', version: '5.x', license: 'MIT', url: 'https://svelte.dev', description: tx('The pages of this site.') },
  { name: 'libSQL', version: '0.14.x', license: 'MIT', url: 'https://github.com/tursodatabase/libsql-client-ts', description: tx('The database of this site.') },
  { name: 'Nodemailer', version: '7.x', license: 'MIT-0', url: 'https://nodemailer.com', description: tx('Sends our email.') },
  { name: 'uqr', version: '0.1.x', license: 'MIT', url: 'https://github.com/unjs/uqr', description: tx('Draws the QR codes for eSIMs.') },
  { name: 'Lucide', version: 'latest', license: 'ISC', url: 'https://github.com/lucide-icons/lucide', description: tx('Consistent open-source icon library.') },
  { name: 'circle-flags', version: '2.8.x', license: 'MIT', url: 'https://github.com/HatScripts/circle-flags', description: tx('The round flags.') },
  { name: 'Gabarito', version: 'latest', license: 'OFL-1.1', url: 'https://github.com/naipefoundry/gabarito', description: tx('Font of the headings.') },
  { name: 'Hanken Grotesk', version: 'latest', license: 'OFL-1.1', url: 'https://github.com/marcologous/hanken-grotesk', description: tx('Font of the text.') },
  { name: 'IBM Plex Sans Arabic', version: 'latest', license: 'OFL-1.1', url: 'https://github.com/IBM/plex', description: tx('Font of the Arabic text.') },
  { name: 'DM Sans, Outfit', version: 'latest', license: 'OFL-1.1', url: 'https://github.com/googlefonts/dm-fonts', description: tx('Fonts of the menu and the footer.') }
];
