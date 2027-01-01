import { AsyncLocalStorage } from 'node:async_hooks';

/** Who is behind what the server does right now. Then the log can say which administrator it was, without every function passing it on. */
export interface Acting { admin: App.Staff | null; address: string }

export const acting = new AsyncLocalStorage<Acting>();
export const actingAdmin = (): App.Staff | null => acting.getStore()?.admin ?? null;
