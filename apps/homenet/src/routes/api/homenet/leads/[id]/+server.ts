import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { deleteLead, updateLeadStatus, type LeadStatus } from '$lib/server/homenetStore';

const STATUSES: LeadStatus[] = ['new', 'contacted', 'scheduled', 'closed'];

export const PATCH: RequestHandler = async ({ params, request }) => {
  const body = await request.json().catch(() => null);
  const status = body?.status as LeadStatus;
  if (!STATUSES.includes(status)) return json({ error: 'Invalid lead status.' }, { status: 400 });
  const lead = await updateLeadStatus(params.id, status);
  if (!lead) return json({ error: 'Lead not found.' }, { status: 404 });
  return json({ lead });
};

export const DELETE: RequestHandler = async ({ params }) => {
  await deleteLead(params.id);
  return json({ deleted: true });
};
