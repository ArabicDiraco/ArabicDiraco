/**
 * Gives a picture of someone else through our own address. Covers of podcasts are often 3000 pixels wide; this way
 * Netlify can make them small (see $lib/pictures), and their makers don't see who looks at our pages.
 *
 * Never for an address that a visitor sends: the routes say themselves where the picture comes from.
 */
const KINDS = /^image\/(jpeg|png|webp|gif|avif)$/;
const MOST = 12_000_000;

export async function passOn(address: string | undefined): Promise<Response> {
  if (address?.startsWith('https://')) {
    try {
      const res = await fetch(address, {
        headers: { accept: 'image/webp,image/png,image/jpeg,image/*;q=0.8', 'user-agent': 'Mozilla/5.0 (compatible; PodcastReader/1.0)' },
        signal: AbortSignal.timeout(9_000)
      });
      const type = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
      if (res.ok && res.body && KINDS.test(type) && Number(res.headers.get('content-length') ?? 0) <= MOST) {
        return new Response(res.body, {
          headers: {
            'content-type': type,
            'cache-control': 'public, max-age=86400',
            'netlify-cdn-cache-control': 'public, durable, s-maxage=604800, stale-while-revalidate=2592000'
          }
        });
      }
      await res.body?.cancel();
    } catch {
      // The pages draw a cover of their own.
    }
  }
  return new Response(null, { status: 404, headers: { 'cache-control': 'public, max-age=300' } });
}
