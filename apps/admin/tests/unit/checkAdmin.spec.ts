import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkAdmin } from '../../server/utils/checkAdmin';

const api = (status: number, user: unknown = {}) => {
  const fetch = vi.fn(async () => new Response(JSON.stringify(user), { status }));
  vi.stubGlobal('fetch', fetch);
  return fetch;
};

afterEach(() => vi.unstubAllGlobals());

describe('checkAdmin', () => {
  it('lets active administrators in', async () => {
    api(200, { role: 5, status: 0 });
    expect(await checkAdmin('good')).toBe(200);
    api(200, { role: 'SuperAdmin', status: 'Active' });
    expect(await checkAdmin('good')).toBe(200);
  });

  it('refuses a made-up token, and no token without asking', async () => {
    api(401);
    expect(await checkAdmin('anything')).toBe(401);
    const asked = api(200, { role: 5, status: 0 });
    expect(await checkAdmin(undefined)).toBe(401);
    expect(await checkAdmin('two words')).toBe(401);
    expect(asked).not.toHaveBeenCalled();
  });

  it('refuses other roles and suspended administrators', async () => {
    api(200, { role: 'Editor', status: 'Active' });
    expect(await checkAdmin('x')).toBe(403);
    api(200, { role: 'Admin', status: 'Suspended' });
    expect(await checkAdmin('x')).toBe(403);
  });

  it('stays closed when the sign-in service does not answer', async () => {
    api(500);
    expect(await checkAdmin('x')).toBe(503);
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('down'); }));
    expect(await checkAdmin('x')).toBe(503);
  });
});
