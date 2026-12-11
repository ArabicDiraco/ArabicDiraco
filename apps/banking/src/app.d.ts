import type { Lang } from '$lib/i18n';

declare global {
  namespace App {
    interface Error {
      message: string;
      code?: string;
    }
    interface Locals {
      lang: Lang;
      theme: 'light' | 'dark';
      /** The signed-in user as the API described them at login; display only, the API checks every call. */
      user: { id: string; email: string; name: string } | null;
      token: string | null;
    }
  }
}

export {};
