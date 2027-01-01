/** Lines that somebody counted on /business wait here, until they order them on /company. */
const KEPT = 'telebey-team';
/** As many as fit in one order. */
export const MOST = 100;

export type Counts = Record<string, number>;

export function keepTeam(counts: Counts): void {
  try { sessionStorage.setItem(KEPT, JSON.stringify(Object.fromEntries(Object.entries(counts).filter(([, n]) => n > 0)))); } catch { /* private browsing: they choose again */ }
}
export function keptTeam(): Counts {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEPT) ?? '{}') as Counts;
    return Object.fromEntries(Object.entries(kept).filter(([, n]) => Number.isInteger(n) && n > 0));
  } catch {
    return {};
  }
}
export function dropTeam(): void {
  try { sessionStorage.removeItem(KEPT); } catch { /* nothing was kept */ }
}
