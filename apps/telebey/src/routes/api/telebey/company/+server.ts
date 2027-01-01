import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { saveCompany } from '$lib/server/company';
import { sorry } from '$lib/server/sorry';

export const PUT: RequestHandler = async ({ request }) => {
  try {
    return json({ company: await saveCompany(await request.json(), 'admin') });
  } catch (err) {
    return sorry(err, 'Could not save this.');
  }
};
