export function formatNumber(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-US').format(value);
}

export function formatDecimal(value: number | null | undefined, digits = 4): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  }).format(value);
}

export function formatUsd(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `$${value.toFixed(3)}`;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let val = bytes / 1024;
  let unit = units[0];
  for (let i = 1; i < units.length && val >= 1024; i += 1) {
    val /= 1024;
    unit = units[i];
  }
  return `${val.toFixed(val >= 100 ? 0 : val >= 10 ? 1 : 2)} ${unit}`;
}

export function shortHash(hash: string | null | undefined, start = 14, end = 8): string {
  if (!hash) return '—';
  if (hash.length <= start + end + 3) return hash;
  return `${hash.slice(0, start)}…${hash.slice(-end)}`;
}

export function formatRelativeTime(input: string | number | null | undefined): string {
  if (input == null) return '—';
  const time = typeof input === 'number' ? input : Date.parse(input);
  if (!Number.isFinite(time)) return '—';
  const diffSec = Math.max(0, Math.round((Date.now() - time) / 1000));
  if (diffSec < 5) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const days = Math.floor(hr / 24);
  return `${days}d ago`;
}

export function formatTimestamp(input: string | number | null | undefined): string {
  if (input == null) return '—';
  const time = typeof input === 'number' ? input : Date.parse(input);
  if (!Number.isFinite(time)) return '—';
  return new Date(time).toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, ' UTC');
}

export const EXPLORER_BASE = '/explorer';
