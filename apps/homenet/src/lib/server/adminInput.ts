import { safeImage } from '$lib/siteSettings';
import type { ArabicTexts, CreatePropertyInput, PropertyCategory, PropertyReview, PropertyStatus } from './homenetStore';
import { PERMIT_NO_PROBLEM, PERMIT_URL_PROBLEM, readPermitNo, readPermitUrl } from './permit';

/** Reads what Admin sends. Only the fields that were sent are returned; a wrong one gives `problem`. */

const CATEGORIES: PropertyCategory[] = ['house', 'apartment', 'villa', 'office', 'plot'];
const STATUSES: PropertyStatus[] = ['active', 'pending', 'sold', 'rented'];
const REVIEWS: PropertyReview[] = ['waiting', 'approved', 'refused'];

export const PERMIT_MISSING =
  'Fill in the permit number first: Dubai asks for one on every advert. Without it a home can only be saved as paused.';

type Raw = Record<string, unknown>;
type Parsed<T> = { problem: string } | { problem?: undefined; value: Partial<T> };

export async function readBody(request: Request): Promise<Raw | null> {
  const body = await request.json().catch(() => null);
  return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
}

class Reader {
  problem = '';
  value: Raw = {};
  constructor(private raw: Raw) {}

  private set(name: string, read: (v: unknown) => unknown, message: string) {
    const v = this.raw[name];
    if (v === undefined) return;
    const parsed = read(v);
    if (parsed === undefined) this.problem ||= message;
    else this.value[name] = parsed;
  }
  text(name: string, max: number, required = false) {
    this.set(
      name,
      (v) => (typeof v === 'string' && (!required || v.trim()) ? v.trim().slice(0, max) : undefined),
      `Please fill in: ${name}.`
    );
  }
  number(name: string, min: number, max: number) {
    this.set(
      name,
      (v) => {
        const n = v === '' || v === null ? NaN : Number(v);
        return Number.isFinite(n) && n >= min && n <= max ? n : undefined;
      },
      `Please enter a valid number for: ${name}.`
    );
  }
  oneOf(name: string, options: readonly string[]) {
    this.set(name, (v) => (options.includes(v as string) ? v : undefined), `Unknown value for: ${name}.`);
  }
  flag(name: string) {
    this.set(name, (v) => (typeof v === 'boolean' ? v : undefined), `Unknown value for: ${name}.`);
  }
  /** A text with its own rules: `read` gives null for one that is not valid. */
  checked(name: string, read: (text: string) => string | null, message: string) {
    this.set(name, (v) => (typeof v === 'string' ? (read(v) ?? undefined) : undefined), message);
  }
  image(name: string) {
    this.set(name, (v) => (v === '' ? '' : safeImage(v) || undefined), 'Use a photo from this site or an https:// address.');
  }
  list(name: string, max: number, item: (v: unknown) => string | undefined, message: string) {
    this.set(
      name,
      (v) => {
        if (!Array.isArray(v)) return undefined;
        const items = v.slice(0, max).map(item);
        return items.includes(undefined) ? undefined : [...new Set(items as string[])].filter(Boolean);
      },
      message
    );
  }
  arabic(fields: Record<string, number>, lists: string[] = []) {
    const raw = this.raw.ar;
    if (!raw || typeof raw !== 'object') return;
    const ar: ArabicTexts = {};
    for (const [name, max] of Object.entries(fields)) {
      const v = (raw as Raw)[name];
      if (typeof v === 'string' && v.trim()) ar[name] = v.trim().slice(0, max);
    }
    for (const name of lists) {
      const v = (raw as Raw)[name];
      if (Array.isArray(v)) ar[name] = v.map((x) => String(x).trim().slice(0, 80)).filter(Boolean).slice(0, 30);
    }
    this.value.ar = ar;
  }
  done<T>(): Parsed<T> {
    return this.problem ? { problem: this.problem } : { value: this.value as Partial<T> };
  }
}

export function readProperty(raw: Raw): Parsed<CreatePropertyInput> {
  const r = new Reader(raw);
  r.text('title', 120, true);
  r.oneOf('purpose', ['buy', 'rent']);
  r.oneOf('category', CATEGORIES);
  r.oneOf('status', STATUSES);
  r.oneOf('pricePeriod', ['total', 'month', 'year']);
  r.number('price', 1, 1e11);
  r.text('city', 80, true);
  r.text('neighborhood', 80);
  r.text('address', 160);
  r.number('bedrooms', 0, 50);
  r.number('bathrooms', 0, 50);
  r.number('kitchens', 0, 20);
  r.number('areaSqft', 0, 10_000_000);
  if (raw.yearBuilt === null || raw.yearBuilt === '') r.value.yearBuilt = null;
  else r.number('yearBuilt', 1900, new Date().getFullYear() + 10);
  r.flag('featured');
  r.checked('permitNo', readPermitNo, PERMIT_NO_PROBLEM);
  r.checked('permitUrl', readPermitUrl, PERMIT_URL_PROBLEM);
  r.oneOf('review', REVIEWS);
  r.text('reviewNote', 400);
  r.text('description', 8000);
  r.list('amenities', 30, (v) => (typeof v === 'string' ? v.trim().slice(0, 80) : undefined), 'Unknown value for: amenities.');
  r.list('images', 20, (v) => safeImage(v) || undefined, 'Use photos from this site or https:// addresses.');
  if (raw.agentId === null || raw.agentId === '') r.value.agentId = null;
  else r.text('agentId', 60);
  r.arabic({ title: 160, city: 80, neighborhood: 80, address: 200, description: 8000 }, ['amenities']);
  return r.done();
}

export interface AgentInput {
  name: string;
  agency: string;
  role: string;
  phone: string;
  email: string;
  city: string;
  bio: string;
  avatarUrl: string;
  rating: number;
  licenceNo: string;
  verified: boolean;
  ar: ArabicTexts;
}

export function readAgent(raw: Raw): Parsed<AgentInput> {
  const r = new Reader(raw);
  r.text('name', 80, true);
  r.text('agency', 120, true);
  r.text('role', 80);
  r.text('phone', 40);
  r.text('email', 160);
  r.text('city', 80);
  r.text('bio', 4000);
  r.image('avatarUrl');
  r.number('rating', 0, 5);
  r.text('licenceNo', 60);
  r.flag('verified');
  r.arabic({ name: 80, agency: 120, role: 80, city: 80, bio: 4000 });
  return r.done();
}

export interface NewsInput {
  title: string;
  category: string;
  summary: string;
  body: string;
  imageUrl: string;
  author: string;
  publishedAt: string;
  ar: ArabicTexts;
}

export function readNews(raw: Raw): Parsed<NewsInput> {
  const r = new Reader(raw);
  r.text('title', 160, true);
  r.text('category', 60);
  r.text('summary', 600);
  r.text('body', 40_000);
  r.image('imageUrl');
  r.text('author', 80);
  if (typeof raw.publishedAt === 'string' && raw.publishedAt) {
    const date = new Date(raw.publishedAt);
    if (Number.isNaN(date.getTime())) r.problem ||= 'Please choose a valid date.';
    else r.value.publishedAt = date.toISOString();
  }
  r.arabic({ title: 160, category: 60, summary: 600, body: 40_000, author: 80 });
  return r.done();
}
