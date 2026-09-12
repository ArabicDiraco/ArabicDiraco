import { vi } from 'vitest';

const storage: Record<string, string> = {};
globalThis.localStorage = {
  getItem: (key: string) => storage[key] ?? null,
  setItem: (key: string, val: string) => { storage[key] = String(val); },
  removeItem: (key: string) => { delete storage[key]; },
  clear: () => { Object.keys(storage).forEach(k => delete storage[k]); },
  key: (i: number) => Object.keys(storage)[i] ?? null,
  length: 0
} as Storage;

const classList = new Set<string>();
(globalThis as any).document = {
  documentElement: {
    classList: {
      add: (cls: string) => classList.add(cls),
      remove: (cls: string) => classList.delete(cls),
      contains: (cls: string) => classList.has(cls)
    }
  },
  cookie: ''
};

(globalThis as any).window = {
  matchMedia: vi.fn().mockReturnValue({
    matches: true,
    addEventListener: vi.fn()
  })
};

try {
  Object.defineProperty(globalThis, 'navigator', {
    value: {
      mediaSession: {
        metadata: null,
        setActionHandler: vi.fn()
      }
    },
    configurable: true,
    writable: true
  });
} catch {
  // Ignore
}

(globalThis as any).MediaMetadata = class {
  constructor(public data: any) {}
};
