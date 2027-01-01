import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { readUpload } from '$lib/server/siteContent';

export const GET: RequestHandler = ({ params, request }) =>
  readUpload(params.name, request.headers.get('range')) ?? error(404, 'Not found');
