import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async () => {
  return json({
    status: 'ok',
    service: 'telebey-apigate',
    core: 'open5gs',
    timestamp: new Date().toISOString()
  });
};
