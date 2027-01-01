import { AsyncLocalStorage } from 'node:async_hooks';

/** What the server does by itself, such as checking every line. It waits for what customers do. */
const byItself = new AsyncLocalStorage<true>();
export const inBackground = <T>(work: () => Promise<T>): Promise<T> => byItself.run(true, work);

const MINUTE = 60_000;

/**
 * For a supplier that only takes so many calls a minute. Wait for the answer before each call. Customers go first, and what runs in the
 * background only gets `forBackground` of them, so there is always room for somebody who just paid.
 */
export function pace(perMinute: number, forBackground: number): () => Promise<void> {
  let gone: { at: number; background: boolean }[] = [];
  const first: (() => void)[] = [];
  const after: (() => void)[] = [];
  let timer: NodeJS.Timeout | undefined;

  function letGo(): void {
    clearTimeout(timer);
    const now = Date.now();
    gone = gone.filter((g) => now - g.at < MINUTE);
    const pass = (from: (() => void)[], background: boolean) => {
      gone.push({ at: now, background });
      from.shift()!();
    };
    while (first.length && gone.length < perMinute) pass(first, false);
    while (!first.length && after.length && gone.length < perMinute && gone.filter((g) => g.background).length < forBackground) pass(after, true);
    if (first.length || after.length) timer = setTimeout(letGo, Math.max(20, gone[0].at + MINUTE - now)).unref();
  }

  return () => new Promise((go) => {
    (byItself.getStore() ? after : first).push(go);
    letGo();
  });
}
