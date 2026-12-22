import { goto } from '$app/navigation';
import { langFromPath, localizeHref, stripLang, DEFAULT_LANG } from '$lib/i18n';

/** Sign-in page that returns to the current page. */
export function loginHref(url: URL): string {
  const lang = langFromPath(url.pathname) ?? DEFAULT_LANG;
  return localizeHref(lang, `/login?next=${encodeURIComponent(stripLang(url.pathname) + url.search)}`);
}

/**
 * Saves or removes a home. `show` gets the new set right away; the result is the set that was really stored.
 * Visitors who are not signed in go to the sign-in page.
 */
export async function toggleSaved(
  current: Set<string>,
  propertyId: string,
  signedIn: boolean,
  show: (next: Set<string>) => void
): Promise<Set<string>> {
  if (!signedIn) {
    await goto(loginHref(new URL(location.href)));
    return current;
  }
  const next = new Set(current);
  if (!next.delete(propertyId)) next.add(propertyId);
  show(next);
  const res = await fetch('/api/homenet/favorites', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ propertyId })
  }).catch(() => null);
  return res?.ok ? next : current;
}
