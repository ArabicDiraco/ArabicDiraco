import type { W1Client, UserProfile } from '@w1/sdk';

declare global {
  namespace App {
    interface Locals {
      w1: W1Client;
      user: UserProfile | null;
      accessToken?: string;
      siteSessionToken?: string;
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
