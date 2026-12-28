import { get } from 'svelte/store';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deviceSaves, followSaves, isKept, readSaves, savedNow, toggleSave } from '$lib/stores/deviceSaves';

const KEY = 'arabicdiraco_saved';
let kept: Map<string, string>;

beforeEach(() => {
  kept = new Map();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) });
  deviceSaves.set([]);
});

describe('what a visitor keeps in this browser', () => {
  it('is saved and taken away again', () => {
    expect(toggleSave({ kind: 'crypto', id: 'bitcoin', title: 'Bitcoin' })).toBe(true);
    expect(toggleSave({ kind: 'stock', id: 'AAPL', title: 'Apple' })).toBe(true);
    expect(savedNow().map((s) => s.id)).toEqual(['AAPL', 'bitcoin']);
    expect(isKept(get(deviceSaves), 'crypto', 'bitcoin')).toBe(true);
    expect(toggleSave({ kind: 'crypto', id: 'bitcoin', title: 'Bitcoin' })).toBe(false);
    expect(savedNow().map((s) => s.id)).toEqual(['AAPL']);
  });

  it('follows another tab', () => {
    const listeners: ((e: { key: string }) => void)[] = [];
    vi.stubGlobal('window', { addEventListener: (_: string, f: () => void) => listeners.push(f), removeEventListener: () => {} });
    const stop = followSaves();
    kept.set(KEY, JSON.stringify([{ kind: 'home', id: 'h1', title: 'A home', at: '' }]));
    listeners[0]({ key: KEY });
    expect(get(deviceSaves)).toHaveLength(1);
    stop();
  });

  it('ignores what is not a save, and links to other websites', () => {
    expect(readSaves('not json')).toEqual([]);
    expect(readSaves('{}')).toEqual([]);
    const list = readSaves(
      JSON.stringify([
        null,
        { kind: 'other', id: '1', title: 'x' },
        { kind: 'content', id: '2', title: 'Story', href: '//evil.example.com' },
        { kind: 'content', id: '3', title: 'Story', href: '/article/a/1' }
      ])
    );
    expect(list.map((s) => [s.id, s.href])).toEqual([
      ['2', undefined],
      ['3', '/article/a/1']
    ]);
  });

  it('still works when the browser keeps nothing', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('blocked');
      }
    });
    expect(toggleSave({ kind: 'stock', id: 'AAPL', title: 'Apple' })).toBe(true);
    expect(get(deviceSaves)).toHaveLength(1);
  });
});
