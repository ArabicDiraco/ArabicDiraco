import { ART } from './artwork';
import type { Profile } from './accountStore';
import { BAD_WORDS, hasBadWords } from './badWords';
import {
  listAdvisedFor,
  listAgents,
  listProperties,
  updateProperty,
  type CreatePropertyInput,
  type HomeNetProperty,
  type PropertyCategory,
  type PropertyStatus
} from './homenetStore';
import { PERMIT_NO_PROBLEM, PERMIT_URL_PROBLEM, readPermitNo, readPermitUrl } from './permit';
import { MAX_PHOTOS, savePhotos } from './uploads';

const CATEGORIES: PropertyCategory[] = ['house', 'apartment', 'villa', 'office', 'plot'];
const STATUSES: PropertyStatus[] = ['active', 'pending', 'sold', 'rented'];

/** What HomeNet checks before a home is shown. A new price or status needs no new check. */
const CHECKED = [
  'title', 'purpose', 'category', 'neighborhood', 'address', 'bedrooms', 'bathrooms', 'kitchens', 'areaSqft',
  'yearBuilt', 'permitNo', 'permitUrl', 'description', 'amenities', 'images', 'agentId'
] as const;

/** Homes of one member that can wait at the same time. */
const MAX_WAITING = 20;

/** Advisors that an owner can choose for a home. The examples are not real people. */
export const choosableAgents = async () => (await listAgents()).filter((a) => !a.example);

/** The advisor adds the permit of a home that waits for it; HomeNet still approves the home. Null, or what is wrong. */
export async function saveAdvisedPermit(profile: Profile, id: string, fd: FormData): Promise<{ status: number; error: string } | null> {
  const home = (await listAdvisedFor(profile.id)).find((p) => p.id === id);
  if (!home) return { status: 404, error: 'Property not found.' };
  const permitNo = readPermitNo(String(fd.get('permitNo') ?? ''));
  const permitUrl = readPermitUrl(String(fd.get('permitUrl') ?? ''));
  if (!permitNo) return { status: 400, error: PERMIT_NO_PROBLEM };
  if (permitUrl === null) return { status: 400, error: PERMIT_URL_PROBLEM };
  if (permitNo !== home.permitNo || permitUrl !== home.permitUrl) {
    await updateProperty(home.id, { permitNo, permitUrl, review: 'waiting', reviewNote: '' });
  }
  return null;
}

type Parsed = { ok: true; input: CreatePropertyInput } | { ok: false; error: string };

/** Reads the listing form for a new listing, or for changes to `current`. The error is a translation key. */
export async function parseListingForm(fd: FormData, profile: Profile, current?: HomeNetProperty): Promise<Parsed> {
  const text = (name: string, max: number) =>
    String(fd.get(name) ?? '').replace(/\r\n?/g, '\n').trim().slice(0, max);
  const number = (name: string, max: number) => {
    const n = Number(fd.get(name) ?? 0);
    return Number.isFinite(n) ? Math.min(Math.max(0, n), max) : 0;
  };

  if (!current) {
    const own = await listProperties({ ownerId: profile.id, includeAllStatuses: true });
    if (own.filter((p) => p.review === 'waiting').length >= MAX_WAITING) {
      return { ok: false, error: 'You have many homes waiting for approval. Please wait until HomeNet has looked at them.' };
    }
  }

  const title = text('title', 120);
  const price = Number(fd.get('price'));
  if (!title || !Number.isFinite(price) || price <= 0 || price > 1e11) {
    return { ok: false, error: 'Please fill in the listing title and a valid price.' };
  }

  if (hasBadWords(title, text('description', 4000), text('amenities', 600), text('address', 160), text('neighborhood', 80))) {
    return { ok: false, error: BAD_WORDS };
  }

  // An older phone app does not send the permit: what is there stays.
  const permitNo = fd.has('permitNo') ? readPermitNo(text('permitNo', 80)) : (current?.permitNo ?? '');
  const permitUrl = fd.has('permitUrl') ? readPermitUrl(text('permitUrl', 1000)) : (current?.permitUrl ?? '');
  if (permitNo === null) return { ok: false, error: PERMIT_NO_PROBLEM };
  if (permitUrl === null) return { ok: false, error: PERMIT_URL_PROBLEM };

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
    if (wanted && (await choosableAgents()).some((a) => a.id === wanted)) agentId = wanted;
  }

  const input = {
    title,
    purpose,
    category: CATEGORIES.includes(category) ? category : 'house',
    price,
    currency: 'AED',
    pricePeriod: purpose === 'buy' ? 'total' : fd.get('pricePeriod') === 'month' ? 'month' : 'year',
    city: 'Dubai',
    neighborhood: text('neighborhood', 80),
    address: text('address', 160),
    bedrooms: Math.round(number('bedrooms', 50)),
    bathrooms: Math.round(number('bathrooms', 50)),
    kitchens: Math.round(number('kitchens', 20)),
    areaSqft: Math.round(number('areaSqft', 10_000_000)),
    yearBuilt: yearBuilt >= 1900 ? yearBuilt : null,
    status: current && STATUSES.includes(status) ? status : 'active',
    permitNo,
    permitUrl,
    description: text('description', 4000),
    amenities: text('amenities', 600).split(/[,،]/).map((s) => s.trim()).filter(Boolean).slice(0, 20),
    images: images.length ? images : [ART[CATEGORIES.includes(category) ? category : 'house']],
    agentId
  } satisfies CreatePropertyInput;

  // Saving a home that was not approved sends it in again, whatever was changed.
  const check =
    !current ||
    current.review === 'refused' ||
    CHECKED.some((name) => JSON.stringify(input[name]) !== JSON.stringify(current[name]));
  return { ok: true, input: check ? { ...input, review: 'waiting', reviewNote: '' } : input };
}
