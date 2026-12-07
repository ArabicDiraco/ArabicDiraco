// See https://svelte.dev/docs/kit/types#app.d.ts
import type { UserProfile } from '@w1/sdk';

declare global {
  namespace App {
    interface Error {
      message: string;
    }
    interface Locals {
      /** Signed in through the central DIRACO auth platform, or null. */
      user: UserProfile | null;
    }
  }
}

export {};
