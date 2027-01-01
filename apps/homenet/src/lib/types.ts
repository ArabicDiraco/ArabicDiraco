import type { Lang } from './i18n';

export type PropertyPurpose = 'buy' | 'rent';
export type PropertyCategory = 'house' | 'apartment' | 'villa' | 'office' | 'plot';
export type PropertyStatus = 'active' | 'pending' | 'sold' | 'rented';
export type PropertyReview = 'waiting' | 'approved' | 'refused';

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
  /** Advertising permit of the Dubai Land Department (Trakheesi), and the address in its QR code. */
  permitNo: string;
  permitUrl: string;
  /** Check by HomeNet; only its owner and Admin get to see a home that is not approved. */
  review: PropertyReview;
  reviewNote: string;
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

export type ListingState = 'online' | 'waiting' | 'refused' | 'paused' | 'sold' | 'rented';

/** How a home is doing, for the member who placed it. */
export function listingState(p: Pick<HomeNetProperty, 'status' | 'review' | 'permitNo' | 'example'>): ListingState {
  if (p.status === 'sold' || p.status === 'rented') return p.status;
  if (p.review === 'refused') return 'refused';
  if (p.status === 'pending') return 'paused';
  return p.review === 'approved' && (p.permitNo || p.example) ? 'online' : 'waiting';
}

export const LISTING_STATES: Record<ListingState, string> = {
  online: 'Online',
  waiting: 'Waiting for approval',
  refused: 'Not approved',
  paused: 'Paused',
  sold: 'Sold',
  rented: 'Rented'
};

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
