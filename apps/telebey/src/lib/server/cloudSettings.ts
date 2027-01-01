import { DEFAULT_ALLOWED, DEFAULT_BLOCKED } from './cloudKinds';
import { cloudDb } from './cloudTables';
import { logAudit } from './telebeyStore';

/** Parts of Cloud that can be shut as a whole. */
export interface CloudDoors {
  /** Links that open without signing in. */
  links: boolean;
  /** Pages where others send you files. */
  requests: boolean;
  /** Sending from a phone with a code. */
  phone: boolean;
  /** Emailing a link. */
  mail: boolean;
  /** Keys for programs. */
  api: boolean;
}

export interface CloudSettings {
  quotaBytes: number;
  maxFileBytes: number;
  allowedExtensions: string[];
  blockedExtensions: string[];
  doors: CloudDoors;
}

const MB = 1024 * 1024;
/** Customers don't need keys for programs, so that door only opens in Admin. */
const DOORS: CloudDoors = { links: true, requests: true, phone: true, mail: true, api: false };

const extensions = (list: string[]) => [...new Set(list.map((s) => s.trim().toLowerCase().replace(/^\./, '')).filter((s) => /^[a-z0-9]{1,12}$/.test(s)))];

export async function getCloudSettings(): Promise<CloudSettings> {
  const rows = (await (await cloudDb()).execute('SELECT key, value FROM telebey_cloud_settings')).rows;
  const saved = new Map(rows.map((r) => [String(r.key), String(r.value)]));
  const number = (key: string, least: number, normal: number) => Math.max(least, Number(saved.get(key)) || normal);
  const words = (key: string, normal: string[]) => (saved.has(key) ? extensions(saved.get(key)!.split(',')) : normal);
  let doors = DOORS;
  try { doors = { ...DOORS, ...(JSON.parse(saved.get('doors') ?? '{}') as Partial<CloudDoors>) }; } catch {}
  return {
    quotaBytes: number('quota_bytes', 10 * MB, 5 * 1024 * MB),
    maxFileBytes: number('max_file_bytes', MB, 100 * MB),
    allowedExtensions: words('allowed_extensions', DEFAULT_ALLOWED),
    blockedExtensions: words('blocked_extensions', DEFAULT_BLOCKED),
    doors
  };
}

export const cloudDoors = async (): Promise<CloudDoors> => (await getCloudSettings()).doors;

export async function updateCloudSettings(input: Partial<Omit<CloudSettings, 'doors'>> & { doors?: Partial<CloudDoors> }): Promise<CloudSettings> {
  const now = await getCloudSettings();
  const save: Record<string, string> = {};
  if (Number.isFinite(input.quotaBytes) && input.quotaBytes! >= 10 * MB) save.quota_bytes = String(Math.floor(input.quotaBytes!));
  if (Number.isFinite(input.maxFileBytes) && input.maxFileBytes! >= MB) save.max_file_bytes = String(Math.floor(input.maxFileBytes!));
  if (input.allowedExtensions) save.allowed_extensions = extensions(input.allowedExtensions).join(',');
  if (input.blockedExtensions) save.blocked_extensions = extensions(input.blockedExtensions).join(',');
  if (input.doors) {
    save.doors = JSON.stringify(Object.fromEntries((Object.keys(DOORS) as (keyof CloudDoors)[]).map((k) => [k, typeof input.doors![k] === 'boolean' ? input.doors![k] : now.doors[k]])));
  }
  const at = new Date().toISOString();
  const entries = Object.entries(save);
  if (entries.length) {
    await (await cloudDb()).batch(
      entries.map(([key, value]) => ({
        sql: 'INSERT INTO telebey_cloud_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
        args: [key, value, at]
      })),
      'write'
    );
    await logAudit('admin', 'cloud.settings.update', 'cloud', `Changed ${entries.map(([key]) => key.replace(/_/g, ' ')).join(', ')}`);
  }
  return getCloudSettings();
}
