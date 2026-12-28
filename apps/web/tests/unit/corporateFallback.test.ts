import { describe, expect, it, vi } from 'vitest';
import { ArabicDiracoApiError } from '@arabicdiraco/sdk';
import { loadActivity, loadCorporatePage } from '$lib/server/corporate';

function event(fail: () => never) {
  return { locals: { arabicdiraco: { getSitePage: fail, getSite: fail, getSiteEntry: fail, getSiteEntries: fail } } } as never;
}
const offline = () => {
  throw new Error('fetch failed');
};

describe('corporate pages without the CMS', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});

  it.each(['about', 'investments', 'group', 'strategy', 'contact', 'corporate', 'corporate/legal'])('shows the built-in %s page', async (slug) => {
    const { page, site } = await loadCorporatePage(event(offline), slug);
    expect(page.slug).toBe(slug);
    expect(page.sections.length).toBeGreaterThan(0);
    expect(site?.name).toBe('DIRACO');
  });

  it('shows a built-in activity', async () => {
    const { entry, others } = await loadActivity(event(offline), 'holdings');
    expect(entry.slug).toBe('holdings');
    expect(others).toHaveLength(5);
  });

  it('says that a page does not exist, and only "later" when a CMS did not answer', async () => {
    const api = vi.spyOn(await import('$lib/server/api'), 'apiConfigured');
    api.mockReturnValue(false);
    await expect(loadCorporatePage(event(offline), 'corporate/qwerty')).rejects.toMatchObject({ status: 404 });
    await expect(loadActivity(event(offline), 'qwerty')).rejects.toMatchObject({ status: 404 });
    api.mockReturnValue(true);
    await expect(loadActivity(event(offline), 'qwerty')).rejects.toMatchObject({ status: 503 });
    api.mockRestore();
  });

  it('keeps a page the CMS removed away', async () => {
    const gone = () => {
      throw new ArabicDiracoApiError(404, { code: 'not_found', message: 'Not found' });
    };
    await expect(loadCorporatePage(event(gone), 'about')).rejects.toMatchObject({ status: 404 });
  });
});
