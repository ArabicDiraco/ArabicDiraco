import { createLead, getPropertyFor, isOnline, listAgents } from './homenetStore';
import { TOO_MANY, tooMany, type From } from './limits';

/** Requests of visitors: a viewing, a question for an advisor or for HomeNet, and mortgage requests. */

const EMAIL = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"'.]{2,}$/;

export interface RequestInput {
  name: string;
  email: string;
  phone: string;
  preferredDate: string;
  message: string;
}

const line = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** What the visitor typed, cut to a normal length. */
export function readRequest(raw: Record<string, unknown>): RequestInput {
  const date = line(raw.preferredDate, 10);
  return {
    name: line(raw.name, 80),
    email: line(raw.email, 160),
    phone: line(raw.phone, 40),
    preferredDate: /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)) ? date : '',
    message: typeof raw.message === 'string' ? raw.message.replace(/\r\n?/g, '\n').trim().slice(0, 2000) : ''
  };
}

export type RequestAbout = { propertyId?: string; agentId?: string; title?: string };
type Sent = { id: string; error?: undefined } | { error: string; status: number };

/** Stores a request. The error is a translation key. */
export async function sendRequest(from: From, input: RequestInput, about: RequestAbout): Promise<Sent> {
  if (!input.name || !EMAIL.test(input.email)) {
    return { error: 'Please enter your name and a valid email address.', status: 400 };
  }
  const property = about.propertyId ? await getPropertyFor(about.propertyId) : null;
  if (about.propertyId && !property) return { error: 'Property not found.', status: 404 };
  if (property && !isOnline(property)) return { error: 'This home is no longer available.', status: 409 };
  const agent = !property && about.agentId ? (await listAgents()).find((a) => a.id === about.agentId) : null;
  if (tooMany(from, 'request', 10, 10)) return { error: TOO_MANY, status: 429 };

  const lead = await createLead({
    propertyId: property?.id ?? null,
    propertyTitle: property?.title ?? (line(about.title, 160) || (agent ? `Question for ${agent.name}` : '')),
    agentId: property?.agentId ?? agent?.id ?? null,
    name: input.name,
    email: input.email,
    phone: input.phone,
    preferredDate: input.preferredDate || null,
    message: input.message || (property ? `Interested in ${property.title}` : '')
  });
  return { id: lead.id };
}
