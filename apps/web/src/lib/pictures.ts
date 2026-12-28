/** Publishers that send a smaller picture when its address asks for a width (`w`). */
const WITH_WIDTH = new Set(['www.aljazeera.com', 'www.aljazeera.net', 'techcrunch.com', 'www.nasa.gov', 'assets.science.nasa.gov', 'images.theconversation.com']);

/** The BBC has every picture in these widths, as a part of its address. */
const BBC = /^(https:\/\/ichef\.bbci\.co\.uk\/ace\/\w+\/)(\d+)(\/.+)$/;
const BBC_WIDTHS = [240, 480, 800];

/** The same picture from its publisher, but not much wider than needed. The address itself when it can't be asked. */
function fromPublisher(address: string, width: number): string {
  const bbc = address.match(BBC);
  if (bbc) {
    const enough = BBC_WIDTHS.find((w) => w >= width && w < Number(bbc[2]));
    return enough ? `${bbc[1]}${enough}${bbc[3]}` : address;
  }
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return address;
  }
  if (!WITH_WIDTH.has(url.hostname)) return address;
  const query = url.searchParams;
  const now = Number(query.get('w') ?? query.get('resize')?.split(',')[0]) || 0;
  if (now && now <= width) return address;
  const height = Number(query.get('h'));
  if (now && height) query.set('h', String(Math.round((height * width) / now)));
  query.delete('resize');
  query.set('w', String(width));
  return url.href;
}

/**
 * A picture that is about `width` pixels wide; it can always fail, so keep the picture itself at hand.
 * Netlify makes a small one of a picture on this website, in the lightest format a browser knows; on another server it is
 * used as it is. `__NETLIFY__` is filled in when the website is built (vite.config.ts).
 */
export function small(address: string, width: number): string {
  if (!address.startsWith('/')) return fromPublisher(address, width);
  return __NETLIFY__ ? `/.netlify/images?url=${encodeURIComponent(address)}&w=${width}` : address;
}
