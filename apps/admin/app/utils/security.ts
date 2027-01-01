import { CircleAlert, Info, Siren, TriangleAlert } from 'lucide-vue-next';

/** What the site calls how bad something is, and how Admin says it. The icon is always there too, so nobody depends on the colour. */
export type SecurityLevel = 'info' | 'low' | 'medium' | 'high' | 'critical';
export const SECURITY_LEVELS: Record<SecurityLevel, { label: string; badge: string; icon: typeof Info }> = {
  critical: { label: 'Act now', badge: 'danger', icon: Siren },
  high: { label: 'Serious', badge: 'danger', icon: TriangleAlert },
  medium: { label: 'Look at it', badge: 'changed', icon: CircleAlert },
  low: { label: 'Small', badge: 'archived', icon: Info },
  info: { label: 'To know', badge: 'archived', icon: Info },
};

export interface SecurityEvent {
  n: number; at: string; kind: string; level: SecurityLevel; who: string; address: string; country: string; target: string; details: Record<string, unknown>; text: string;
}

/** “today at 12:03”, or with the date when it's longer ago. */
export function moment(at: string): string {
  const time = new Date(at);
  const clock = time.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days === 0) return `today at ${clock}`;
  if (days === 1) return `yesterday at ${clock}`;
  return `${time.toLocaleDateString(undefined, { dateStyle: 'medium' })}, ${clock}`;
}

/** Customers have a number in the log. Here their address is in its place. */
export const withNames = (text: string, names: Record<string, string>): string => Object.entries(names).reduce((t, [id, name]) => t.replaceAll(id, name), text);

/** Everything a line knows besides who and where, in one sentence. */
export const aboutEvent = (e: Pick<SecurityEvent, 'target' | 'details'>, names: Record<string, string>): string =>
  withNames([e.target, ...Object.entries(e.details ?? {}).filter(([, v]) => v !== '' && v !== null).map(([k, v]) => `${k}: ${v}`)].filter(Boolean).join(', '), names);
