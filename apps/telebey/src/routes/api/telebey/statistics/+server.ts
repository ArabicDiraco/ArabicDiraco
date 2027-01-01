import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { statistics } from '$lib/server/insights';

export const GET: RequestHandler = async () => json(await statistics());
