import { describe, expect, it } from 'vitest';
import { safePath } from '../../app/utils/safePath';

describe('where to go after signing in', () => {
  it('goes to a page of Admin', () => {
    expect(safePath('/telebey/orders?tab=paid#x')).toBe('/telebey/orders?tab=paid#x');
    expect(safePath('/')).toBe('/');
  });
  it('never to another website, or back to signing in', () => {
    for (const link of ['//evil.example', '/\\evil.example', 'https://evil.example', 'javascript:alert(1)', '/a\nb', '/\t/evil.example', '/login', '/login?redirect=/x', '/install', '', undefined, null, ['/a'], 5])
      expect(safePath(link)).toBe('/');
  });
});
