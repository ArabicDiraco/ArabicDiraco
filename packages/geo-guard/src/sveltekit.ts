import { detectVisitorCountry, type DetectResult } from './countryDetector.js';
import { evaluateGeoPolicy, loadGeoConfig, type GeoDecision } from './policy.js';

export interface GeoGuardOptions {
  siteName: string;
  extraRegisterPaths?: string[];
  extraBypassPaths?: string[];
}

const STATIC_EXT = /\.(?:css|js|mjs|map|svg|png|jpe?g|webp|gif|ico|woff2?|ttf|mp4|webm|webmanifest|txt|xml)$/i;

function shouldBypass(pathname: string, headers: Headers, extraBypassPaths?: string[]): boolean {
  if (
    pathname.startsWith('/_app/') ||
    pathname.startsWith('/.well-known/') ||
    pathname === '/healthz' ||
    pathname === '/api/telebey/health' ||
    pathname === '/robots.txt' ||
    pathname === '/llms.txt' ||
    pathname === '/sitemap.xml' ||
    STATIC_EXT.test(pathname)
  ) {
    return true;
  }

  // Allow Diraco Admin server-to-server proxy calls authenticated with Bearer token
  if (pathname.startsWith('/api/') && /^Bearer\s+/i.test(headers.get('authorization') || '')) {
    return true;
  }

  if (extraBypassPaths?.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return true;
  }

  return false;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderBlockedHtml(siteName: string, decision: GeoDecision, isRegisterOnly: boolean): string {
  const title = isRegisterOnly
    ? `${siteName} — Dubai (UAE) Registration Only`
    : `${siteName} — Unavailable in Your Region`;
  const heading = isRegisterOnly
    ? 'Registration is currently focused on Dubai (UAE)'
    : 'Service not available in your region';
  const headingAr = isRegisterOnly
    ? 'التسجيل متاح حاليًا في دبي (الإمارات العربية المتحدة) فقط'
    : 'الخدمة غير متوفرة في منطقتك';
  const detail = isRegisterOnly
    ? `Your current region is detected as ${decision.countryName} (${decision.country}). You can browse public information on ${siteName}, while new registrations, account creation, and service activations are restricted to Dubai, United Arab Emirates.`
    : `${siteName} and Arabic Diraco services are focused on Dubai, United Arab Emirates, and are not offered in ${decision.countryName} (${decision.country}).`;
  const detailAr = isRegisterOnly
    ? `تم اكتشاف موقعك في ${decision.countryName} (${decision.country}). يمكنك تصفح الموقع، بينما يقتصر التسجيل وتفعيل الخدمات حاليًا على دبي، الإمارات العربية المتحدة.`
    : `تركز خدمات ${siteName} ودرعكو العربية على دبي، الإمارات العربية المتحدة، ولا تتوفر الخدمة في ${decision.countryName} (${decision.country}).`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>${escapeHtml(title)}</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 1.5rem;
      background: #f5f5f7;
      color: #121417;
      font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .card {
      width: 100%;
      max-width: 560px;
      background: #ffffff;
      border: 1px solid #ebecef;
      border-radius: 18px;
      padding: 2.25rem;
      box-shadow: 0 2px 4px rgba(16, 18, 24, 0.04), 0 16px 40px rgba(16, 18, 24, 0.08);
    }
    .kicker {
      display: inline-block;
      padding: 0.25rem 0.7rem;
      border-radius: 999px;
      background: #f4f4f6;
      color: #121417;
      font-size: 0.75rem;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      margin-bottom: 1rem;
    }
    h1 {
      margin: 0 0 0.75rem;
      font-size: 1.6rem;
      line-height: 1.25;
      letter-spacing: -0.02em;
    }
    p {
      margin: 0 0 1.25rem;
      font-size: 0.96rem;
      line-height: 1.65;
      color: #4b5563;
    }
    .ar {
      direction: rtl;
      text-align: right;
      padding-top: 1.15rem;
      margin-top: 1.15rem;
      border-top: 1px solid #ebecef;
      font-family: 'IBM Plex Sans Arabic', Tahoma, sans-serif;
    }
    .ar h2 {
      margin: 0 0 0.45rem;
      font-size: 1.15rem;
      color: #121417;
    }
    .ar p { margin: 0; font-size: 0.92rem; }
    .meta {
      margin-top: 1.5rem;
      padding-top: 1rem;
      border-top: 1px solid #ebecef;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.75rem;
      font-size: 0.8rem;
      color: #6b7079;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      padding: 0.6rem 1.15rem;
      border-radius: 999px;
      background: #121417;
      color: #ffffff;
      font-size: 0.86rem;
      font-weight: 600;
      text-decoration: none;
    }
  </style>
</head>
<body>
  <main class="card">
    <span class="kicker">${escapeHtml(siteName)} · Dubai Focus (UAE)</span>
    <h1>${escapeHtml(heading)}</h1>
    <p>${escapeHtml(detail)}</p>
    <div class="ar" lang="ar" dir="rtl">
      <h2>${escapeHtml(headingAr)}</h2>
      <p>${escapeHtml(detailAr)}</p>
    </div>
    <div class="meta">
      <span>Detected region: ${escapeHtml(decision.country)} · HTTP ${decision.statusCode || 451}</span>
      ${isRegisterOnly ? '<a href="/" class="btn">Back to site</a>' : '<span>Arabic Diraco</span>'}
    </div>
  </main>
</body>
</html>`;
}

/**
 * SvelteKit-compatible geo gate to call at the top of `hooks.server.ts`.
 * Returns a `Response` when the request must be blocked or redirected, or `{ country, policy }` when allowed.
 * `source` says how the country was found. It is left out for addresses that aren't checked.
 */
export async function checkGeoAccess(
  event: { request: Request; url: URL; getClientAddress?: () => string },
  options: GeoGuardOptions
): Promise<{ blockedResponse: Response | null; country: string; policy: GeoDecision['action']; source?: DetectResult['source'] }> {
  const { pathname } = event.url;
  if (shouldBypass(pathname, event.request.headers, options.extraBypassPaths)) {
    return { blockedResponse: null, country: 'AE', policy: 'allow' };
  }

  let fallbackIp: string | null = null;
  try {
    fallbackIp = event.getClientAddress?.() ?? null;
  } catch {
    fallbackIp = null;
  }

  const config = loadGeoConfig();
  if (options.extraRegisterPaths?.length) {
    config.registerPathPrefixes = Array.from(new Set([...config.registerPathPrefixes, ...options.extraRegisterPaths]));
  }

  const detected = await detectVisitorCountry(event.request.headers, event.url, {
    fallbackIp,
    defaultCountry: config.primaryCountry
  });

  const decision = evaluateGeoPolicy(detected.country, pathname, event.request.method, config);

  const commonHeaders: Record<string, string> = {
    'x-diraco-country': decision.country,
    'x-diraco-geo-policy': decision.action,
    'cache-control': 'no-store'
  };

  if (decision.action === 'redirect' && decision.redirectUrl) {
    return {
      blockedResponse: new Response(null, {
        status: decision.statusCode || 302,
        headers: { ...commonHeaders, location: decision.redirectUrl }
      }),
      country: decision.country,
      policy: decision.action,
      source: detected.source
    };
  }

  if (decision.action === 'block-site' || decision.action === 'block-register') {
    const isApi =
      pathname.startsWith('/api/') ||
      (event.request.headers.get('accept') || '').includes('application/json');
    const isRegisterOnly = decision.action === 'block-register';
    const status = decision.statusCode || (isRegisterOnly ? 403 : 451);

    if (isApi) {
      return {
        blockedResponse: new Response(
          JSON.stringify({
            error: decision.reason,
            code: isRegisterOnly ? 'GEO_REGISTRATION_RESTRICTED' : 'GEO_BLOCKED',
            country: decision.country,
            countryName: decision.countryName,
            allowedRegisterCountries: config.allowedRegisterCountries
          }),
          {
            status,
            headers: { ...commonHeaders, 'content-type': 'application/json; charset=utf-8' }
          }
        ),
        country: decision.country,
        policy: decision.action,
        source: detected.source
      };
    }

    return {
      blockedResponse: new Response(renderBlockedHtml(options.siteName, decision, isRegisterOnly), {
        status,
        headers: { ...commonHeaders, 'content-type': 'text/html; charset=utf-8' }
      }),
      country: decision.country,
      policy: decision.action,
      source: detected.source
    };
  }

  return { blockedResponse: null, country: decision.country, policy: decision.action, source: detected.source };
}
