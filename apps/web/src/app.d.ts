import type { ArabicDiracoClient, UserProfile } from '@arabicdiraco/sdk';

declare global {
  /** True in the version made for Netlify; see vite.config.ts. */
  const __NETLIFY__: boolean;

  namespace App {
    interface Locals {
      arabicdiraco: ArabicDiracoClient;
      user: UserProfile | null;
      /** The person's API token, for server-side calls only; never put it in page data. */
      accessToken?: string;
      /** Why a signed-in person has no API session (see `$lib/server/apiSession`). */
      apiNote?: import('$lib/server/apiSession').ApiAccessNote | null;
      siteSessionToken?: string;
    }
    interface Platform {
      /** What Netlify tells about a request; not there on a server of our own. */
      context?: { geo?: { country?: { code?: string } } };
    }
    interface PageData {
      user?: UserProfile | null;
      title?: string;
      description?: string;
      canonicalUrl?: string;
      ogImage?: string;
      jsonLd?: Record<string, unknown>;
    }
  }
}

export {};
