/** Helpers for Telebey ApiGate & Open5GS Router Dashboard pages in Diraco Admin. */
export const useTelebey = () => {
  const site = String(useRuntimeConfig().public.telebeyUrl || 'http://localhost:3006').replace(/\/+$/, '');

  const problem = (e: any): string =>
    e?.data?.error || e?.data?.data?.error || e?.data?.message || 'This did not work. Please try again.';

  const ambrUnitLabel = (unit: number): string => {
    if (unit === 0) return 'bps';
    if (unit === 1) return 'Kbps';
    if (unit === 2) return 'Mbps';
    if (unit === 3) return 'Gbps';
    return 'Tbps';
  };

  const sstLabel = (sst: number): string => {
    if (sst === 1) return '1 · eMBB';
    if (sst === 2) return '2 · URLLC';
    if (sst === 3) return '3 · MIoT';
    return String(sst);
  };

  const randomHex32 = (): string => {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  };

  const money = (cents: number): string => `$${(Number(cents || 0) / 100).toFixed(2)}`;

  const gb = (mb: number): string => String(Number((Number(mb || 0) / 1024).toFixed(1)));

  /** “United Arab Emirates” for AE. */
  const countryName = (code: string): string => {
    try {
      return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code;
    } catch {
      return code;
    }
  };

  return { site, problem, ambrUnitLabel, sstLabel, randomHex32, money, gb, countryName };
};
