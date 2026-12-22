import type { Lang } from './i18n';

export type PropertyPurpose = 'buy' | 'rent';
export type PropertyCategory = 'house' | 'apartment' | 'villa' | 'office' | 'plot';
export type PropertyStatus = 'active' | 'pending' | 'sold' | 'rented';

export interface HomeNetAgent {
  id: string;
  name: string;
  agency?: string;
  role: string;
  phone: string;
  email: string;
  avatarUrl: string;
  city: string;
  bio: string;
  rating?: number;
  verified: boolean;
  profileId?: string | null;
  licenceNo?: string;
  listingsCount?: number;
  /** Made up, to show how the site works. */
  example?: boolean;
  createdAt: string;
}

export interface HomeNetProperty {
  id: string;
  slug: string;
  title: string;
  purpose: PropertyPurpose;
  category: PropertyCategory;
  price: number;
  currency: string;
  pricePeriod: 'total' | 'month' | 'year';
  city: string;
  neighborhood: string;
  address: string;
  bedrooms: number;
  bathrooms: number;
  kitchens: number;
  areaSqft: number;
  yearBuilt: number | null;
  featured: boolean;
  status: PropertyStatus;
  description: string;
  amenities: string[];
  images: string[];
  agentId: string | null;
  agent?: HomeNetAgent | null;
  ownerId?: string | null;
  example?: boolean;
  /** English and Arabic text to search in; added to pages, not to the API. */
  searchText?: string;
  /** City name in every language of the site. */
  cityNames?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface HomeNetStats {
  totalProperties: number;
  activeProperties: number;
  forSale: number;
  forRent: number;
  featuredProperties: number;
  totalAgents: number;
  totalLeads: number;
  newLeads: number;
  portfolioValue?: number;
}

export function formatAed(amount: number, lang: Lang = 'en'): string {
  const num = Math.round(amount).toLocaleString('en-US');
  return lang === 'ar' ? `${num} درهم` : `AED ${num}`;
}

export function formatPrice(p: Pick<HomeNetProperty, 'price' | 'currency' | 'pricePeriod'>, lang: Lang = 'en'): string {
  const num = formatAed(p.price, lang);
  if (p.pricePeriod === 'month') return lang === 'ar' ? `${num} / شهريًا` : `${num} / mo`;
  if (p.pricePeriod === 'year') return lang === 'ar' ? `${num} / سنويًا` : `${num} / yr`;
  return num;
}

/** "Palm Jumeirah, Dubai" / "نخلة جميرا، دبي" */
export function placeName(p: Pick<HomeNetProperty, 'neighborhood' | 'city'>, lang: Lang = 'en'): string {
  return [p.neighborhood, p.city].filter(Boolean).join(lang === 'ar' ? '، ' : ', ');
}
