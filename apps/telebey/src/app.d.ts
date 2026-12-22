declare global {
  namespace App {
    interface SessionUser {
      id: string;
      email: string;
      username: string;
      displayName: string;
    }

    interface Locals {
      user: SessionUser | null;
    }
  }
}

export {};
