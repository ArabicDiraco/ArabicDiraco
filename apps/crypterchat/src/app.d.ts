declare global {
  namespace App {
    interface SessionUser {
      id: string;
      email: string;
      username: string;
      displayName: string;
      walletAddress?: string;
      authProvider?: 'authentic' | 'walletconnect' | 'injected';
    }

    interface Locals {
      user: SessionUser | null;
      country: string;
    }
  }
}

export {};
