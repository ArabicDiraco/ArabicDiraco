import type { DataUnit } from './settings';

export const PER_MB: Record<DataUnit, number> = { B: 1_048_576, KB: 1024, MB: 1, GB: 1 / 1024 };
const UNITS = Object.keys(PER_MB) as DataUnit[];
/**
 * What Zetexa's data counter means. Its documents don't say what it counts in, nor whether it counts what was used or what is left. It shows when
 * we know how much was used: nothing, on an eSIM that was never installed, or 90% when the report about that just came in. And whatever counts use can't
 * be far over what the package holds, so a very big number can only be bytes.
 */
export function whatItCounts(counter: number, sizeMb: number, used: 'nothing' | 'most' | 'unknown', countsLeft?: boolean): { unit?: DataUnit; countsLeft?: boolean } {
  const near = (from: number, to: number) => UNITS.find((u) => counter >= sizeMb * PER_MB[u] * from && counter <= sizeMb * PER_MB[u] * to);
  if (used === 'nothing') {
    const unit = near(0.97, 1.03);
    return counter === 0 ? { countsLeft: false } : unit ? { unit, countsLeft: true } : {};
  }
  if (used === 'most') {
    const [spent, left] = [near(0.88, 1.05), near(0.03, 0.11)];
    if (spent && countsLeft !== true) return { unit: spent, countsLeft: false };
    return left && countsLeft !== false ? { unit: left, countsLeft: true } : {};
  }
  return countsLeft === false && counter > sizeMb * PER_MB.KB * 1.2 ? { unit: 'B' } : {};
}
