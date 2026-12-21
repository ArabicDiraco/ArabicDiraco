// See https://svelte.dev/docs/kit/types#app.d.ts
import type { PayUser } from '$lib/server/authFlow';

declare global {
  namespace App {
    interface Error {
      message: string;
    }
    interface Locals {
      /** Signed in through the central DIRACO auth platform (auth.diraco.com), or null. */
      user: PayUser | null;
    }
  }
}

export {};
