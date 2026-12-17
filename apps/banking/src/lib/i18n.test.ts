import { describe, expect, it } from 'vitest';
import { dictionaries, statusLabel, translator } from './i18n';

describe('translations', () => {
  it('has every English text in Arabic, and none left empty', () => {
    const en = Object.keys(dictionaries.en).sort();
    expect(Object.keys(dictionaries.ar).sort()).toEqual(en);
    for (const [k, v] of Object.entries(dictionaries.ar)) expect(v.trim(), k).not.toBe('');
  });

  it('keeps the sandbox and not-a-bank notice in both languages', () => {
    expect(translator('en')('sandbox.banner')).toMatch(/not a licensed bank/i);
    expect(translator('ar')('sandbox.banner')).toContain('ليس بنكًا مرخصًا');
  });

  it('labels statuses', () => {
    expect(statusLabel('pending_approval', 'en')).toBe('Pending approval');
    expect(statusLabel('completed', 'ar')).toBe('مكتمل');
    expect(statusLabel('unknown_word', 'ar')).toBe('Unknown word');
  });
});
