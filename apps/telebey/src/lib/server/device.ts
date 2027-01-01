/** What a phone or computer says about itself. It can lie, so this only names a device and notices when one turns into another. */

const APPS: [RegExp, string][] = [
  [/\bTelebey ?Cloud\//i, 'Telebey Cloud app'],
  [/\bTelebey\//i, 'Telebey app'],
  [/\bEdg(?:e|A|iOS)?\//, 'Edge'],
  [/\bOPR\/|\bOPT\//i, 'Opera'],
  [/\bSamsungBrowser\//i, 'Samsung Internet'],
  [/\bFirefox\/|\bFxiOS\//i, 'Firefox'],
  [/Chrom(?:e|ium)\/|\bCriOS\//, 'Chrome'],
  [/\bSafari\//i, 'Safari']
];
const SYSTEMS: [RegExp, string][] = [
  [/\biPhone\b|\biPod\b/, 'iPhone'],
  [/\biPad\b/, 'iPad'],
  [/\bAndroid\b/, 'Android'],
  [/\bMacintosh\b|\bMac OS X\b/, 'Mac'],
  [/\bWindows\b/, 'Windows'],
  [/\bCrOS\b/, 'Chromebook'],
  [/\bCFNetwork\/|\bDarwin\//, 'iPhone'],
  [/\bLinux\b/, 'Linux']
];
const first = (list: [RegExp, string][], text: string) => list.find(([looks]) => looks.test(text))?.[1] ?? '';

/** “Safari” on “iPhone”. Both are empty when it doesn't say. */
export const deviceName = (userAgent: string | null): { app: string; system: string } => ({ app: first(APPS, userAgent ?? ''), system: first(SYSTEMS, userAgent ?? '') });

/** For in a sentence, in every language. */
export const deviceLabel = ({ app, system }: { app: string; system: string }): string => (app && system ? `${app} (${system})` : app || system || '?');

/**
 * The kind of device, which stays the same after updates and when a phone asks for the desktop site: then an iPhone says that it
 * is a Mac, and an Android phone that it runs Linux. Empty when we can't tell, such as for the part of an iPhone that plays videos.
 */
export function deviceKind(userAgent: string | null): string {
  const text = userAgent ?? '';
  const maker = /iPhone|iPad|iPod|Macintosh|Mac OS X|CFNetwork|Darwin/.test(text) ? 'apple' : /Windows/.test(text) ? 'windows' : /Android|Linux|CrOS/.test(text) ? 'google' : '';
  const engine = /\bTelebey(?: ?Cloud)?\//i.test(text) ? 'app' : /\bFirefox\//.test(text) ? 'gecko' : /Chrom(?:e|ium)\//.test(text) ? 'blink' : /AppleWebKit\//.test(text) ? 'webkit' : '';
  return maker && engine ? `${maker} ${engine}` : '';
}
