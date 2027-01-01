import { randomInt, timingSafeEqual } from 'node:crypto';

export interface SetupStatus { installed: boolean; databaseConnected: boolean; message: string }

export async function setupStatus(): Promise<SetupStatus> {
  const res = await fetch(`${apiBase()}/api/v1/setup/status`, { headers: { accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(10_000) }).catch(() => null);
  const body = res?.ok ? ((await res.json().catch(() => null)) as Partial<SetupStatus> | null) : null;
  // No answer isn't the same as not set up yet.
  if (typeof body?.installed !== 'boolean') throw new Refusal(503, 'Arabic Diraco doesn’t answer right now. Try again in a moment.');
  return { installed: body.installed, databaseConnected: body.databaseConnected === true, message: String(body.message ?? '') };
}

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
let code = '';
/** Whoever installs Admin becomes its first administrator, so that takes a code from the log of this server, or from ADMIN_INSTALL_CODE. */
export function installCode(): string {
  if (code) return code;
  const own = process.env.ADMIN_INSTALL_CODE?.trim() ?? '';
  code = own.length >= 12 ? own : Array.from({ length: 12 }, () => LETTERS[randomInt(32)]).join('').replace(/(.{4})(?=.)/g, '$1-');
  if (code !== own) console.warn(`[admin] Admin isn’t installed yet. To do that you need this code: ${code}`);
  return code;
}
const plain = (text: string): Buffer => Buffer.from(text.toUpperCase().replace(/[^A-Z0-9]/g, ''));
export const isInstallCode = (given: string): boolean => {
  const [a, b] = [plain(given), plain(installCode())];
  return a.length === b.length && timingSafeEqual(a, b);
};
