import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TOPICS, pieces, plainAnswer, questions } from '$lib/support/questions';
import { sectionGroups } from '$lib/sections';

const cases = [
  { canLogIn: false, hasStocks: false },
  { canLogIn: true, hasStocks: true }
];

describe('the help page', () => {
  it.each(cases)('has answers whose links lead to a page (%o)', (site) => {
    const list = questions(site);
    const keys = new Set(TOPICS.map((t) => t.key));
    expect(new Set(list.map((q) => q.q)).size).toBe(list.length);
    for (const { topic, a } of list) {
      expect(keys.has(topic)).toBe(true);
      expect(plainAnswer(a)).not.toMatch(/[[\]]|undefined/);
      for (const { href } of pieces(a)) {
        if (href && href !== '/about') expect(existsSync(`src/routes${href}/+page.svelte`), href).toBe(true);
      }
    }
  });

  it('doesn’t promise what isn’t there', () => {
    const text = JSON.stringify(questions(cases[0]));
    expect(text).toContain('nothing to log in to at the moment');
    expect(text).toContain('We don’t have real stock prices yet');
  });

  it('makes links only of addresses on this website', () => {
    expect(pieces('See [Saved](/saved), or [x](//evil.example) and [y](https://evil.example).')).toEqual([
      { text: 'See ' },
      { text: 'Saved', href: '/saved' },
      { text: ', or [x](//evil.example) and [y](https://evil.example).' }
    ]);
  });
});

describe('the parts of Diraco', () => {
  it('all have their own page', () => {
    for (const { href } of sectionGroups.flatMap((g) => g.items)) expect(existsSync(`src/routes${href}/+page.svelte`), href).toBe(true);
  });
});
