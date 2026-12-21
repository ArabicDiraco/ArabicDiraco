import { defineEventHandler, getQuery, readBody, setResponseStatus } from 'h3';

export default defineEventHandler(async (event) => {
  const base = (process.env.HOMENET_API_URL || process.env.PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const path = event.context.params?.path || '';
  const query = getQuery(event);
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (Array.isArray(v)) {
      for (const item of v) qs.append(k, String(item));
    } else if (v != null) {
      qs.set(k, String(v));
    }
  }
  const target = `${base}/api/homenet/${path}${qs.toString() ? `?${qs.toString()}` : ''}`;
  const method = event.method || 'GET';
  const hasBody = method !== 'GET' && method !== 'HEAD';
  const body = hasBody ? await readBody(event).catch(() => undefined) : undefined;

  const res = await fetch(target, {
    method,
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });

  setResponseStatus(event, res.status);
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
});
