import { describe, expect, it } from 'vitest';
import { small } from '$lib/pictures';

describe('small pictures', () => {
  it('are asked from the publisher, not wider than needed', () => {
    expect(small('https://www.aljazeera.com/wp-content/uploads/2026/12/a.jpg?resize=1920%2C1440', 240)).toBe('https://www.aljazeera.com/wp-content/uploads/2026/12/a.jpg?w=240');
    expect(small('https://www.nasa.gov/wp-content/uploads/2026/12/a.jpg?w=2048', 600)).toBe('https://www.nasa.gov/wp-content/uploads/2026/12/a.jpg?w=600');
    expect(small('https://www.aljazeera.net/wp-content/uploads/a.jpg', 400)).toBe('https://www.aljazeera.net/wp-content/uploads/a.jpg?w=400');
    expect(small('https://assets.science.nasa.gov/dynamicimage/a.jpg?w=2048&h=1024&fit=clip', 512)).toBe('https://assets.science.nasa.gov/dynamicimage/a.jpg?w=512&h=256&fit=clip');
  });

  it('come from the widths the BBC has', () => {
    const at = (w: number) => `https://ichef.bbci.co.uk/ace/standard/${w}/cpsprodpb/d15d/live/a.jpg`;
    expect(small(at(976), 240)).toBe(at(240));
    expect(small(at(976), 400)).toBe(at(480));
    expect(small(at(976), 1000)).toBe(at(976));
    expect(small('https://ichef.bbci.co.uk/ace/ws/800/cpsprodpb/a.jpg', 600)).toBe('https://ichef.bbci.co.uk/ace/ws/800/cpsprodpb/a.jpg');
  });

  it('are left alone when they are small already, or nobody can make them smaller', () => {
    for (const same of ['https://techcrunch.com/wp-content/a.jpg?w=200', 'https://cdn.decrypt.co/wp-content/a.jpg', 'https://pictures.example.com/a.jpg?w=2000', '/pictures/show/a.jpg', 'data:image/png;base64,AA', 'https://', ''])
      expect(small(same, 240)).toBe(same);
  });
});
