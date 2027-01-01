export interface AdminUser {
  id: string;
  email: string;
  username: string;
  displayName: string;
  role: string;
  avatarUrl?: string;
}

/** Where somebody is at the second step, as the Telebey site tells it. */
export interface Door {
  /** `fresh` is inside, with a second step from the last ten minutes. */
  state: 'outside' | 'inside' | 'fresh';
  who: { id: string; name: string; role: string; admin: boolean };
  enrolled: boolean;
  /** No administrator has a second step yet, so the setup code is in the log of the Telebey site. */
  first: boolean;
  has: { passkey: boolean; app: boolean; recovery: number };
  /** Passkeys belong to one address, so they only work once ADMIN_ORIGIN is set there. */
  canPasskey: boolean;
  factors: { id: string; kind: 'passkey' | 'app'; name: string; createdAt: string; usedAt: string | null }[];
}

export type AdminSession = { user: AdminUser; door: Door } | { user: null; door: null };
