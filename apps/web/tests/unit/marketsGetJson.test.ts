import { afterEach, describe, expect, it, vi } from 'vitest';
import { getJson } from '$lib/server/markets/cache';

const url = 'https://prices.example/v1/coins?key=secret';
const say = (...answers: (Response | Error)[]) => {
  const ask = vi.fn(async () => {
    const next = answers.shift()!;
    if (next instanceof Error) throw next;
    return next;
  });
  vi.stubGlobal('fetch', ask);
  return ask;
};
const timeout = () => Object.assign(new Error('late'), { name: 'TimeoutError' });

describe('asking a price provider', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 500 });
  afterEach(() => {
    vi.unstubAllGlobals();
    warn.mockClear();
  });

  it('asks once more when it is busy or the connection failed', async () => {
    const busy = say(new Response('', { status: 429 }), Response.json({ ok: 1 }));
    await expect(getJson(url)).resolves.toEqual({ ok: 1 });
    expect(busy).toHaveBeenCalledTimes(2);
    const broken = say(new TypeError('fetch failed'), Response.json({ ok: 2 }));
    await expect(getJson(url)).resolves.toEqual({ ok: 2 });
    expect(broken).toHaveBeenCalledTimes(2);
  });

  it('gives up after that, and never writes the address in the log', async () => {
    const ask = say(new Response('', { status: 429 }), new Response('', { status: 429 }));
    await expect(getJson(url)).rejects.toMatchObject({ status: 503 });
    expect(ask).toHaveBeenCalledTimes(2);
    expect(warn.mock.calls.flat().join()).toContain('prices.example (429)');
    expect(warn.mock.calls.flat().join()).not.toContain('secret');
  });

  it('doesn’t ask again when that is no use', async () => {
    for (const [answer, status] of [[new Response('', { status: 404 }), 404], [new Response('', { status: 401 }), 503], [timeout(), 503]] as const) {
      const ask = say(answer);
      await expect(getJson(url)).rejects.toMatchObject({ status });
      expect(ask).toHaveBeenCalledTimes(1);
    }
  });
});
