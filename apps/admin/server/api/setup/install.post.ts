import { readBody } from 'h3';

/** The very first step of a new Arabic Diraco. Closed for good once that is done. */
export default defineAdminHandler(async (event) => {
  if ((await setupStatus()).installed) throw new Refusal(403, 'Admin is already installed.');
  const body = ((await readBody(event).catch(() => null)) ?? {}) as Record<string, unknown>;
  const go = startTry(event, 'installing admin');
  if (go.closed) throw new Refusal(429, 'Too many tries. Wait a quarter of an hour.');
  if (!isInstallCode(String(body.code ?? ''))) throw new Refusal(400, 'That isn’t the install code. It is in the log of the Admin server.');
  go.right();
  const text = (name: string, most = 200) => String(body[name] ?? '').slice(0, most);
  const res = await fetch(`${apiBase()}/api/v1/setup/install`, {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json' },
    body: JSON.stringify({ connectionString: text('connectionString', 2000) || null, email: text('email'), username: text('username'), password: text('password', 1000), displayName: text('displayName') }),
    redirect: 'error',
    signal: AbortSignal.timeout(120_000)
  }).catch(() => { throw new Refusal(503, 'Arabic Diraco doesn’t answer right now. Try again in a moment.'); });
  return giveBack(event, res, 'Arabic Diraco');
});
