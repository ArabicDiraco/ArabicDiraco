/**
 * Whether a visitor can use a practice account on the website, and what to tell them when they can't.
 * Shared by the practice account page and the order ticket.
 */
export type PracticeAccess =
  | { state: 'signed-out' }
  | { state: 'no-api'; note: string | null }
  | { state: 'no-account' }
  | { state: 'ready' }
  /** The website has no API: the account is kept in the visitor's browser, without logging in (`deviceAccount.ts`). */
  | { state: 'device' };

export interface AccessText {
  title: string;
  body: string;
  /** Show a "Sign in again" link. */
  signIn: boolean;
}

export function accessText(note: string | null | undefined): AccessText {
  switch (note) {
    case 'STAFF_ACCOUNT':
      return {
        title: 'Practice accounts are for customer accounts',
        body: 'You are signed in with a staff account. Staff work with practice accounts in the admin; to try it here, sign in with a customer account.',
        signIn: false
      };
    case 'EMAIL_NOT_VERIFIED':
      return {
        title: 'Confirm your email address first',
        body: 'Your email address is not confirmed at auth.diraco.com yet. Confirm it there, then sign in again.',
        signIn: true
      };
    case 'ACCOUNT_NOT_ACTIVE':
      return {
        title: 'Your account is not active',
        body: 'Please contact support if you think this is a mistake.',
        signIn: false
      };
    case 'EMAIL_LINKED_ELSEWHERE':
      return {
        title: 'This email address is already linked',
        body: 'Another DIRACO sign-in already uses this email address for the practice account. Please contact support.',
        signIn: false
      };
    case 'UNAVAILABLE':
      return {
        title: 'Practice accounts are not available right now',
        body: 'Try again in a minute.',
        signIn: false
      };
    default:
      return {
        title: 'Sign in again to continue',
        body: 'Your practice account needs a fresh sign-in. Signing in again takes you straight back here.',
        signIn: true
      };
  }
}
