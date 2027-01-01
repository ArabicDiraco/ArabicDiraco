import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { mailOn } from '$lib/server/mail';
import { sentNotices } from '$lib/server/notices';

export const GET: RequestHandler = async () => json({ items: await sentNotices(), mailOn: mailOn() });
