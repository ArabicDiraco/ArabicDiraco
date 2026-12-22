import {
  createLead,
  createProperty,
  getHomeNetStats,
  getPropertyByIdOrSlug,
  listAgents,
  listProperties,
  type HomeNetAgent,
  type HomeNetProperty,
  type HomeNetStats,
  type PropertyCategory,
  type PropertyPurpose
} from './homenetStore';

export function publicSiteUrl(fallbackOrigin: string): string {
  const configured = (process.env.PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '');
  return configured || fallbackOrigin;
}

export async function getProperties(
  _customFetch: typeof fetch,
  params?: { purpose?: string; category?: string; city?: string; q?: string; status?: string }
): Promise<HomeNetProperty[]> {
  return listProperties({
    purpose: params?.purpose && params.purpose !== 'all' ? params.purpose : undefined,
    category: params?.category && params.category !== 'all' ? params.category : undefined,
    city: params?.city && params.city !== 'all' ? params.city : undefined,
    q: params?.q || undefined,
    status: params?.status || 'active'
  });
}

export async function getPropertyById(
  _customFetch: typeof fetch,
  idOrSlug: string
): Promise<HomeNetProperty | null> {
  return getPropertyByIdOrSlug(idOrSlug);
}

export async function getAgents(_customFetch: typeof fetch): Promise<HomeNetAgent[]> {
  return listAgents();
}

export async function getStats(_customFetch: typeof fetch): Promise<HomeNetStats> {
  return getHomeNetStats();
}

export async function createPropertyRemote(
  _customFetch: typeof fetch,
  payload: Record<string, unknown>
): Promise<HomeNetProperty> {
  const purpose: PropertyPurpose = payload.purpose === 'rent' ? 'rent' : 'buy';
  const category = (payload.category as PropertyCategory) || 'house';
  return createProperty({
    title: String(payload.title ?? ''),
    purpose,
    category,
    price: Number(payload.price ?? 0),
    currency: 'AED',
    city: 'Dubai',
    neighborhood: typeof payload.neighborhood === 'string' ? payload.neighborhood : '',
    address: typeof payload.address === 'string' ? payload.address : '',
    bedrooms: Number(payload.bedrooms ?? 0),
    bathrooms: Number(payload.bathrooms ?? 0),
    kitchens: Number(payload.kitchens ?? 1),
    areaSqft: Number(payload.areaSqft ?? 0),
    description: typeof payload.description === 'string' ? payload.description : '',
    amenities: Array.isArray(payload.amenities) ? payload.amenities.map(String) : [],
    images: Array.isArray(payload.images) ? payload.images.map(String) : undefined,
    agentId: typeof payload.agentId === 'string' ? payload.agentId : undefined
  });
}

export async function createLeadRemote(
  _customFetch: typeof fetch,
  payload: Record<string, unknown>
): Promise<{ id: string }> {
  const lead = await createLead({
    propertyId: typeof payload.propertyId === 'string' ? payload.propertyId : null,
    propertyTitle: String(payload.propertyTitle ?? ''),
    agentId: typeof payload.agentId === 'string' ? payload.agentId : null,
    name: String(payload.name ?? ''),
    email: String(payload.email ?? ''),
    phone: String(payload.phone ?? ''),
    preferredDate: typeof payload.preferredDate === 'string' ? payload.preferredDate : null,
    message: String(payload.message ?? '')
  });
  return { id: lead.id };
}
