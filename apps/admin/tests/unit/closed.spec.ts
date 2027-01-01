import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Everything under /api is closed until somebody is inside: the gate looks at the address, and every file looks again itself. The page for
 * the chatbot was once open to anybody with a made up cookie, because one new file did neither.
 */
const API = join(import.meta.dirname, '../../server/api');
const files = readdirSync(API, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')).sort();
const read = (file: string) => readFileSync(join(API, file), 'utf8');
/** What a stranger may ask: whether Admin works, who they are, and signing in or installing. Add nothing here without a very good reason. */
const FOR_STRANGERS = ['[...].ts', 'health.get.ts', 'session/door.post.ts', 'session/index.delete.ts', 'session/index.get.ts', 'session/index.post.ts', 'setup/install.post.ts', 'setup/status.get.ts'];

describe('nothing under /api is open by accident', () => {
  it('every other file asks who is there', () => {
    for (const file of files.filter((f) => !FOR_STRANGERS.includes(f))) {
      expect(read(file), file).toMatch(/defineAdminHandler\(/);
      // The last two only have a key to go on with after both steps, and then the other server looks at it once more.
      expect(read(file), file).toMatch(/await (?:need(?:Admin|Fresh|Inside)\(event\)|askApi\(event,|withKey\(event,)/);
    }
  });
  it('and the gate lets strangers through to exactly those files', () => {
    const gate = readFileSync(join(API, '../middleware/1.gate.ts'), 'utf8');
    const open = [...(/OPEN = new Set\(\[([^\]]*)\]\)/.exec(gate)?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1]).sort();
    const addresses = FOR_STRANGERS.filter((f) => f !== '[...].ts').map((f) => `/api/${f.replace(/(?:\/index)?\.\w+(?:\.\w+)?$/, '')}`);
    expect(open).toEqual([...new Set(addresses)].sort());
    expect(files).toEqual(expect.arrayContaining(FOR_STRANGERS));
  });
  it('and nobody but the session looks at cookies or keys that a visitor sends', () => {
    for (const file of files.filter((f) => !f.startsWith('session/'))) expect(read(file), file).not.toMatch(/getCookie|parseCookies|headers\.cookie|Header\(event, 'authorization'\)/i);
  });
});
