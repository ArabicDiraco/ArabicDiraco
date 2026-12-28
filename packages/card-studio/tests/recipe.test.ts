import { describe, expect, it } from 'vitest';
import { hex, inGamut, lab, lightness } from '../src/colour';
import { BACKDROPS, DESIGNS, FINISHES, FIRST, NAME_MAX, STYLES, cleanName, designOf, fromDesign, lightCard, newColours, read, shuffled, write } from '../src/recipe';

/** Numbers that look random and are the same every time. */
function numbers(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

describe('a card as short text', () => {
  it('comes back as it was, for every design', () => {
    for (const design of DESIGNS) {
      const card = fromDesign(design, { name: 'Layla Al Mansoori', sticker: 'salary-day' });
      expect(read(write(card))).toEqual(card);
    }
  });

  it('keeps names in Arabic, and with dots and dashes', () => {
    for (const name of ['ليلى المنصوري', 'J. R. O’Neil-Haddad', 'Zoë Müller', '']) {
      const card = fromDesign(FIRST, { name });
      expect(read(write(card))?.name).toBe(name);
    }
  });

  it('is safe in a link and a cookie', () => {
    expect(write(fromDesign(FIRST, { name: 'ليلى; J. R. O’Neil', sticker: 'oud' }))).toMatch(/^[\w.%'-]+$/);
  });

  it('refuses everything that is not a card', () => {
    const good = write(fromDesign(FIRST, { name: 'Omar' }));
    const change = (i: number, to: string) => good.split('.').map((p, n) => (n === i ? to : p)).join('.');
    for (const bad of [
      null, undefined, '', 'card', '........', good.slice(0, 20), `${good}.x`,
      change(0, '2'), change(1, '7'), change(1, '-1'), change(1, 'constructor'), change(2, 'zzzzzz'.repeat(4)), change(2, '0a0b0c'), change(2, `${'0a0b0c'.repeat(4)}0`),
      change(3, '1000'), change(3, '-1'), change(3, '1e9'), change(3, '0x'), change(4, '3'), change(5, '9'),
      change(6, '../../admin'), change(6, 'https://x'), change(7, '%E0%A4%A')
    ]) expect(read(bad), String(bad)).toBeNull();
  });

  it('cleans the name in a link of somebody else', () => {
    const text = write({ ...fromDesign(FIRST), name: '<img src=x onerror=alert(1)>' });
    expect(read(text)?.name).toBe('img srcx onerroralert1');
  });
});

describe('the name on the card', () => {
  it('takes letters of every script and drops the rest', () => {
    expect(cleanName('  Layla   Al\tMansoori ')).toBe('Layla Al Mansoori ');
    expect(cleanName('سارة 🌙 حداد')).toBe('سارة حداد');
    expect(cleanName('4111 1111 1111 1111')).toBe('4111 1111 1111 1111');
    expect(cleanName('a\u202Eb\u0000c')).toBe('abc');
  });

  it('is never too long and never half a letter', () => {
    expect([...cleanName('x'.repeat(80))]).toHaveLength(NAME_MAX);
    expect(cleanName('𐤀'.repeat(80))).toBe('𐤀'.repeat(NAME_MAX));
  });
});

describe('designs', () => {
  it('have their own key, names in both languages and choices that exist', () => {
    expect(new Set(DESIGNS.map((d) => d.key)).size).toBe(DESIGNS.length);
    for (const d of DESIGNS) {
      expect(d.name && /\p{Script=Arabic}/u.test(d.ar)).toBe(true);
      expect(STYLES).toContain(d.style);
      expect(FINISHES).toContain(d.finish);
      expect(BACKDROPS).toContain(d.backdrop);
      expect(designOf(fromDesign(d))).toBe(d);
    }
  });

  it('are not ours any more once a colour changes', () => {
    const card = fromDesign(FIRST);
    card.colours[0] = '#123456';
    expect(designOf(card)).toBeNull();
    expect(FIRST.colours[0]).not.toBe('#123456');
  });

  it('get dark letters only when they are light', () => {
    const light = DESIGNS.filter((d) => lightCard(d)).map((d) => d.key);
    expect(light).toEqual(['saffron', 'pearl']);
  });
});

describe('shuffle', () => {
  it('always gives another card that can be kept, and leaves the name alone', () => {
    const random = numbers(7);
    let card = fromDesign(FIRST, { name: 'Omar', sticker: 'oud' });
    for (let i = 0; i < 300; i++) {
      const next = shuffled(card, random);
      expect(next.colours).not.toEqual(card.colours);
      expect(next).toMatchObject({ name: 'Omar', sticker: 'oud', finish: card.finish, backdrop: card.backdrop });
      expect(read(write(next))).toEqual(next);
      card = next;
    }
  });
});

describe('colours', () => {
  it('stay on the screen', () => {
    const random = numbers(3);
    for (let i = 0; i < 200; i++) for (const c of newColours(random)) expect(c).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('go there and back', () => {
    for (const c of ['#000000', '#ffffff', '#6fa8ee', '#b3183f', '#f6b51e']) {
      const [l, a, b] = lab(c);
      expect(inGamut([l, a, b])).toBe(true);
      expect(hex(l, Math.hypot(a, b), (Math.atan2(b, a) * 180) / Math.PI)).toBe(c);
    }
    expect(lightness('#ffffff')).toBeCloseTo(1, 3);
    expect(lightness('#000000')).toBeCloseTo(0, 5);
  });
});
