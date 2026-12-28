import { isSessionStoreConfigured } from './appSession';
import { isAuthenticConfigured } from './authenticAuth';
import { isCentralAuthConfigured } from './centralAuth';

/** The ways to log in that are set up on this server. */
export const loginWays = () => ({
  authentic: isAuthenticConfigured(),
  central: isCentralAuthConfigured() && isSessionStoreConfigured()
});

/** Without a way to log in the site doesn't offer it, and what people save stays on their own device. */
export function canLogIn(): boolean {
  const ways = loginWays();
  return ways.authentic || ways.central;
}
