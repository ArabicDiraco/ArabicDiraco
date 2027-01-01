/** What a server of ours asks for before it goes on. */
export type StepCode = 'SECOND_STEP' | 'CONFIRM';

let waiting: Promise<boolean> | null = null;
let finish: ((done: boolean) => void) | null = null;
/** What the dialog shows now. See StepDialog.vue. */
export const stepAsked = shallowRef<StepCode | null>(null);

/** Called by the dialog. */
export function stepOver(done: boolean): void {
  stepAsked.value = null;
  finish?.(done);
  waiting = finish = null;
}

/**
 * Asks for what is missing and says whether to try again. A page that asks ten things at once gets one dialog, and nothing somebody
 * typed is lost: the same question goes again afterwards.
 */
export async function takeStep(code: unknown): Promise<boolean> {
  if (!import.meta.client) return false;
  if (code === 'SIGN_IN') {
    const { path, fullPath } = useRouter().currentRoute.value;
    if (path !== '/login') await navigateTo(`/login?redirect=${encodeURIComponent(fullPath)}`);
    return false;
  }
  if (code !== 'SECOND_STEP' && code !== 'CONFIRM') return false;
  stepAsked.value = code;
  return (waiting ??= new Promise((resolve) => (finish = resolve)));
}

/** Like fetch, for the Arabic Diraco client. */
export async function fetchWithStep(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const res = await fetch(input, init);
  if (res.status !== 401) return res;
  const body = (await res.clone().json().catch(() => null)) as { code?: unknown } | null;
  return (await takeStep(body?.code)) ? fetch(input, init) : res;
}
