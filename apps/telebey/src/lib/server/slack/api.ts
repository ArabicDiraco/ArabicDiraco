import { setTimeout as wait } from 'node:timers/promises';

export interface SlackAnswer {
  ok: boolean;
  ts?: string;
  channel?: string;
  url?: string;
  user_id?: string;
  bot_id?: string;
  user?: {
    id?: string;
    name?: string;
    real_name?: string;
    profile?: { display_name?: string; real_name?: string };
  };
  error?: string;
}

/** Another address is only for tests. */
const base = (): string => (process.env.SLACK_API_BASE?.trim() || 'https://slack.com/api').replace(/\/+$/, '');

const TRANSIENT_SLACK_ERRORS = new Set(['ratelimited', 'service_unavailable', 'internal_error', 'fatal_error', 'request_timeout']);

/** Asks Slack for something with safe retry on 429 rate limits and transient 5xx/network errors. Never throws or logs tokens. */
export async function askSlack(method: string, token: string, body?: Record<string, unknown>, maxAttempts = 3): Promise<SlackAnswer> {
  const attempts = Math.max(1, Math.min(4, maxAttempts));
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const res = await fetch(`${base()}/${method}`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': body ? 'application/json; charset=utf-8' : 'application/x-www-form-urlencoded'
        },
        body: body ? JSON.stringify(body) : '',
        redirect: 'error',
        signal: AbortSignal.timeout(10_000)
      });
      const pause = Number(res.headers.get('retry-after'));
      if (res.status === 429 && attempt < attempts) {
        const delayMs = pause > 0 && pause <= 30 ? pause * 1000 : 800 * attempt;
        await wait(delayMs);
        continue;
      }
      if (res.status >= 500 && attempt < attempts) {
        await wait(350 * 2 ** (attempt - 1));
        continue;
      }
      const data = (await res.json().catch(() => null)) as SlackAnswer | null;
      if (data?.ok) return data;
      if (data?.error && TRANSIENT_SLACK_ERRORS.has(data.error) && attempt < attempts) {
        await wait(400 * 2 ** (attempt - 1));
        continue;
      }
      return { ok: false, error: data?.error || `HTTP ${res.status}` };
    } catch (err) {
      if (attempt < attempts) {
        await wait(350 * 2 ** (attempt - 1));
        continue;
      }
      return { ok: false, error: err instanceof Error && err.name === 'TimeoutError' ? 'Slack didn’t answer in time.' : 'Slack can’t be reached.' };
    }
  }
  return { ok: false, error: 'Slack can’t be reached.' };
}

/** Slack gives an address to answer the one who pressed a button. Only an address of Slack itself is used. */
export async function answerAt(url: string, body: Record<string, unknown>): Promise<void> {
  const ours = process.env.SLACK_API_BASE?.trim();
  if (!url.startsWith('https://hooks.slack.com/') && !(ours && url.startsWith(new URL('/', ours).href))) return;
  await fetch(url, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(10_000)
  }).catch(() => {});
}
