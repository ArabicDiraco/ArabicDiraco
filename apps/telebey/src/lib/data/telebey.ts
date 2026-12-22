export interface TelebeyPlan {
  id: string;
  code: string;
  name: string;
  price: number;
  data: string;
  description: string;
  features: string[];
  popular?: boolean;
}

export interface TelebeyProduct {
  id: string;
  handle: string;
  name: string;
  description: string;
  price: number; // cents
  category: string;
  rating: number;
  reviews: number;
  image: string;
}

export interface TelebeyStore {
  id: number;
  name: string;
  address: string;
  phone: string;
  hours: string;
  city: string;
  pinX: string;
  pinY: string;
}

export const PLANS: TelebeyPlan[] = [
  {
    id: 'plan-starter',
    code: 'starter_plan',
    name: 'Starter Plan',
    price: 15,
    data: '5GB',
    description: 'A single line for light 5G use at home, on campus, or around town.',
    features: [
      '5GB of 5G data',
      'Unlimited talk and text',
      'Bring your own phone',
      'eSIM ready',
      'Change or pause anytime'
    ]
  },
  {
    id: 'plan-unlimited',
    code: 'unlimited_pro',
    name: 'Unlimited Pro',
    price: 45,
    data: 'Unlimited',
    description: 'Full-speed data for streaming, hotspot, and a busy household.',
    features: [
      'Unlimited 5G data',
      'Mobile hotspot included',
      'Works alongside home internet',
      'Priority on the Telebey network',
      'The price on the card is the monthly price'
    ],
    popular: true
  },
  {
    id: 'plan-explorer',
    code: 'explorer_plus',
    name: 'Global Explorer',
    price: 30,
    data: '20GB',
    description: '20GB you can use at home and while you travel.',
    features: [
      '20GB of travel-ready data',
      'Coverage in 150+ countries',
      'Turn the eSIM on before you fly',
      'Travel data is included in this plan'
    ]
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
    rating: 4.8,
    reviews: 124,
    image: '/assets/iphone15.png'
  },
  {
    id: 'prod_2',
    handle: 'global-data-sim-50gb',
    name: 'Global Data SIM · 50GB',
    description: 'Prepaid 50GB data plan active in over 150 countries. No expiration.',
    price: 4500,
    category: 'Plans',
    rating: 4.9,
    reviews: 892,
    image: '/assets/hero-phone.png'
  },
  {
    id: 'prod_3',
    handle: 'telebey-air-router',
    name: 'Telebey Air Router',
    description: 'Portable 5G hotspot for enterprise professionals and home offices on the go.',
    price: 19900,
    category: 'Routers',
    rating: 4.6,
    reviews: 56,
    image: '/assets/s24ultra.png'
  },
  {
    id: 'prod_4',
    handle: 'magnetic-wireless-charger',
    name: 'Magnetic Wireless Charger',
    description: 'Fast-charging stand compatible with all modern Telebey 5G devices.',
    price: 3900,
    category: 'Accessories',
    rating: 4.5,
    reviews: 210,
    image: '/assets/hero-phone.png'
  },
  {
    id: 'prod_5',
    handle: 'telebey-pro-earbuds',
    name: 'Telebey Pro Earbuds',
    description: 'Noise-cancelling wireless audio designed for clear calls and remote meetings.',
    price: 14900,
    category: 'Accessories',
    rating: 4.7,
    reviews: 345,
    image: '/assets/iphone15.png'
  },
  {
    id: 'prod_6',
    handle: 'unlimited-domestic-plan',
    name: 'Unlimited Domestic Plan',
    description: 'Unlimited talk, text, and 5G data within your home country.',
    price: 6000,
    category: 'Plans',
    rating: 4.4,
    reviews: 1020,
    image: '/assets/s24ultra.png'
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

export const STORES: TelebeyStore[] = [
  {
    id: 1,
    name: 'Telebey Flagship Store',
    address: '123 Innovation Drive, New York, NY 10001',
    phone: '+1 (212) 555-0198',
    hours: '9:00 AM - 8:00 PM',
    city: 'New York',
    pinX: '28%',
    pinY: '32%'
  },
  {
    id: 2,
    name: 'Telebey Downtown Hub',
    address: '456 Broadway Ave, Suite 200, Brooklyn, NY 11201',
    phone: '+1 (718) 555-0142',
    hours: '10:00 AM - 7:00 PM',
    city: 'Brooklyn',
    pinX: '64%',
    pinY: '58%'
  },
  {
    id: 3,
    name: 'Telebey Tech Point',
    address: '789 Queens Blvd, Queens, NY 11375',
    phone: '+1 (347) 555-0167',
    hours: '10:00 AM - 8:00 PM',
    city: 'Queens',
    pinX: '76%',
    pinY: '24%'
  }
];

export const OPEN_SOURCE_LICENSES = [
  { name: 'SvelteKit', version: '2.x', license: 'MIT', url: 'https://kit.svelte.dev', description: 'Web application framework powering Telebey.' },
  { name: 'NestJS', version: '10.x', license: 'MIT', url: 'https://github.com/nestjs/nest', description: 'Progressive Node.js framework for building efficient server-side applications.' },
  { name: 'TypeORM', version: '0.3.x', license: 'MIT', url: 'https://github.com/typeorm/typeorm', description: 'ORM for TypeScript and JavaScript with support for PostgreSQL.' },
  { name: 'Mongoose', version: '8.x', license: 'MIT', url: 'https://github.com/Automattic/mongoose', description: 'MongoDB object modeling for Node.js, used for Open5GS integration.' },
  { name: 'Redis (ioredis)', version: '5.x', license: 'MIT', url: 'https://github.com/redis/ioredis', description: 'High-performance Redis client for caching and session blacklisting.' },
  { name: 'CryptoJS', version: '4.x', license: 'MIT', url: 'https://github.com/brix/crypto-js', description: 'JavaScript library for AES-256 and SHA-256 cryptographic operations.' },
  { name: 'Lucide', version: 'latest', license: 'ISC', url: 'https://github.com/lucide-icons/lucide', description: 'Consistent open-source icon library.' }
];
