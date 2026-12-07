import { describe, it, expect } from 'vitest';
import { parseLanguage, textDirection } from './language';

describe('language', () => {
  it('accepts only en and ar', () => {
    expect(parseLanguage('ar')).toBe('ar');
    expect(parseLanguage('en')).toBe('en');
    expect(parseLanguage('fr')).toBe('en');
    expect(parseLanguage(undefined)).toBe('en');
  });

  it('writes Arabic right to left', () => {
    expect(textDirection('ar')).toBe('rtl');
    expect(textDirection('en')).toBe('ltr');
  });
});
