import { ART } from './artwork';
import type { Profile } from './accountStore';
import { listAgents, type CreatePropertyInput, type HomeNetProperty, type PropertyCategory, type PropertyStatus } from './homenetStore';
import { MAX_PHOTOS, savePhotos } from './uploads';

const CATEGORIES: PropertyCategory[] = ['house', 'apartment', 'villa', 'office', 'plot'];
const STATUSES: PropertyStatus[] = ['active', 'pending', 'sold', 'rented'];

type Parsed = { ok: true; input: CreatePropertyInput } | { ok: false; error: string };

/** Reads the listing form for a new listing, or for changes to `current`. The error is a translation key. */
export async function parseListingForm(fd: FormData, profile: Profile, current?: HomeNetProperty): Promise<Parsed> {
  const text = (name: string, max: number) => String(fd.get(name) ?? '').trim().slice(0, max);
  const number = (name: string, max: number) => {
    const n = Number(fd.get(name) ?? 0);
    return Number.isFinite(n) ? Math.min(Math.max(0, n), max) : 0;
  };

  const title = text('title', 120);
  const price = Number(fd.get('price'));
  if (!title || !Number.isFinite(price) || price <= 0 || price > 1e11) {
    return { ok: false, error: 'Please fill in the listing title and a valid price.' };
  }

  // Only photos this listing already had can be kept; an address typed into the form is ignored.
  const kept = fd.getAll('keepImage').map(String).filter((url) => current?.images.includes(url));
  const uploaded = await savePhotos(fd.getAll('photos'), MAX_PHOTOS - Math.min(kept.length, MAX_PHOTOS));
  if (!uploaded) {
    return { ok: false, error: 'Please use up to 8 JPEG, PNG or WebP photos of at most 5 MB each.' };
  }

  const images = [...kept, ...uploaded];
  const purpose = fd.get('purpose') === 'rent' ? 'rent' : 'buy';
  const category = String(fd.get('category')) as PropertyCategory;
  const status = String(fd.get('status')) as PropertyStatus;
  const yearBuilt = Math.round(number('yearBuilt', new Date().getFullYear() + 10));

  // Agents are the advisor of their own listings, shown once verified. Others sell themselves or choose an advisor.
  let agentId: string | null = null;
  if (profile.agent) agentId = profile.agent.id;
  else {
    const wanted = text('agentId', 60);
    if (wanted && (await listAgents()).some((a) => a.id === wanted)) agentId = wanted;
  }

  return {
    ok: true,
    input: {
      title,
      purpose,
      category: CATEGORIES.includes(category) ? category : 'house',
      price,
      currency: 'AED',
      pricePeriod: purpose === 'buy' ? 'total' : fd.get('pricePeriod') === 'month' ? 'month' : 'year',
      city: 'Dubai',
      neighborhood: text('neighborhood', 80),
      address: text('address', 160),
      bedrooms: number('bedrooms', 50),
      bathrooms: number('bathrooms', 50),
      kitchens: number('kitchens', 20),
      areaSqft: number('areaSqft', 10_000_000),
      yearBuilt: yearBuilt >= 1900 ? yearBuilt : null,
      status: current && STATUSES.includes(status) ? status : 'active',
      description: text('description', 4000),
      amenities: text('amenities', 600).split(/[,،]/).map((s) => s.trim()).filter(Boolean).slice(0, 20),
      images: images.length ? images : [ART[CATEGORIES.includes(category) ? category : 'house']],
      agentId
    }
  };
}
