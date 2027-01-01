declare global {
  namespace App {
    interface SessionUser {
      id: string;
      email: string;
      username: string;
      displayName: string;
      /** The email address is theirs for sure, so what others gave to that address is for them. */
      sure: boolean;
      /** The phone or computer they are on, see sessions.ts. Empty for a program with a key. */
      session: string;
    }

    /** Somebody with an account for Admin. */
    interface Staff {
      id: string;
      name: string;
      role: string;
      /** May do everything here. Others, such as editors, only work on other websites in Admin. */
      admin: boolean;
    }

    interface PageState {
      /** The file of Telebey Cloud that is open on top of the page. */
      file?: string;
    }

    interface Locals {
      requestId: string;
      user: SessionUser | null;
      /** The administrator behind this request, checked in every way. See adminAccess.ts. */
      admin: Staff | null;
      /** Only on the way in, at the second step: somebody with a good password. That alone allows nothing. */
      staff: Staff | null;
      lang: 'en' | 'ar';
      /** Where the visitor is, by two letters, and whether they can order there. */
      market: { country: string; open: boolean };
    }
  }
}

export {};
