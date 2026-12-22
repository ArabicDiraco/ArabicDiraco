declare global {
  namespace App {
    interface SessionUser {
      id: string;
      email: string;
      username: string;
      displayName: string;
    }

    interface Locals {
      lang: import('$lib/i18n').Lang;
      user: SessionUser | null;
      /** The request came from a signed-in administrator, through Admin. */
      admin?: boolean;
    }
  }
}

export {};
