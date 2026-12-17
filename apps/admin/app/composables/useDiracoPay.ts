/**
 * Diraco Pay in the admin: DIRO operations (/api/v1/diro/admin), Live Chat (/api/v1/admin/live-chat) and the website's
 * texts and languages (/api/v1/admin/site-texts/diraco-pay). Moved here from the Diraco Pay website's own /admin.
 * The API decides everything (roles, the authenticator code for changes); these helpers only call it.
 */

export class DiracoPayApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export const DIRACO_PAY_SITE = 'diraco-pay';

export function useDiracoPayApi() {
  const config = useRuntimeConfig();
  const token = useCookie<string | null>('arabicdiraco_admin_token', { readonly: true });
  const base = String(import.meta.server ? config.arabicDiracoInternalApiUrl : config.public.arabicDiracoApiUrl).replace(/\/$/, '');

  function headers(extra: Record<string, string> = {}, json = false): Record<string, string> {
    const h: Record<string, string> = { Accept: 'application/json', ...extra };
    if (json) h['Content-Type'] = 'application/json';
    if (token.value) h.Authorization = `Bearer ${token.value}`;
    return h;
  }

  async function call<T>(path: string, init: { method?: string; body?: unknown; mfa?: string } = {}): Promise<T> {
    const res = await fetch(base + path, {
      method: init.method ?? 'GET',
      headers: headers(init.mfa ? { 'X-Diro-Mfa-Code': init.mfa } : {}, init.body !== undefined),
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    if (res.status === 204 || res.status === 202) return null as T;
    const text = await res.text();
    const data = text ? safeJson(text) : null;
    if (!res.ok) {
      const d = (data ?? {}) as { error?: unknown; message?: string; detail?: string; title?: string };
      const message = d.message || d.detail || (typeof d.error === 'string' && !/^[A-Z_]+$/.test(d.error) ? d.error : '') || d.title || `Request failed (${res.status}).`;
      throw new DiracoPayApiError(res.status, typeof d.error === 'string' ? d.error : String(res.status), message);
    }
    return data as T;
  }

  /** Reads a Server-Sent Events stream with the bearer token (EventSource can't send one). Returns a stop function. */
  function stream(path: string, onEvent: (event: { type: string } & Record<string, unknown>) => void, onState?: (live: boolean) => void): () => void {
    const ctrl = new AbortController();
    let stopped = false;
    const run = async () => {
      while (!stopped) {
        try {
          const res = await fetch(base + path, { headers: headers({ Accept: 'text/event-stream' }), signal: ctrl.signal });
          if (!res.ok || !res.body) throw new Error(String(res.status));
          onState?.(true);
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buf = '';
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            buf += decoder.decode(value, { stream: true });
            let i;
            while ((i = buf.indexOf('\n\n')) >= 0) {
              const frame = buf.slice(0, i);
              buf = buf.slice(i + 2);
              const data = frame.split('\n').filter((l) => l.startsWith('data: ')).map((l) => l.slice(6)).join('\n');
              if (data) {
                const parsed = safeJson(data);
                if (parsed && typeof parsed === 'object' && 'type' in parsed) onEvent(parsed as { type: string });
              }
            }
          }
        } catch {
          if (stopped) return;
        }
        onState?.(false);
        if (!stopped) await new Promise((r) => setTimeout(r, 3000));
      }
    };
    if (import.meta.client) run();
    return () => {
      stopped = true;
      ctrl.abort();
    };
  }

  return { call, stream };
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export function payError(err: unknown): string {
  if (err instanceof DiracoPayApiError) {
    if (err.status === 401) return 'Sign in again.';
    if (err.status === 403) return err.message || 'Your role may not do this.';
    return err.message;
  }
  return errorMessage(err);
}

// ---------------------------------------------------------------------- DIRO types (as the API returns them)

export interface DiroTotal { currency: string; gross: number; refunded: number; count: number }
export interface DiroProviderStatus { provider: string; mode: string; configured: boolean; enabled: boolean; liveApproved: boolean; methods: { method: string; enabled: boolean }[]; problem: string | null }
export interface DiroAdminOverview {
  merchants: number; customers: number; paymentsByStatus: Record<string, number>; volume: DiroTotal[]; deliveriesPending: number;
  deliveriesDead: number; disputesOpen: number; failedLast24h: number; ledgerBalanced: boolean; providers: DiroProviderStatus[]; liveApproved: boolean;
}
export interface DiroPage<T> { items: T[]; page: number; pageSize: number; total: number }
export interface DiroPayment {
  id: string; merchantName: string; description: string; status: string; amount: number; currency: string; amountDisplay: string; provider: string;
  providerPaymentId: string | null; mode: string; method: string | null; reference: string | null; createdAt: string;
  history?: { from: string; to: string; source: string; providerStatus: string | null; at: string; note?: string | null }[];
}
export interface DiroDelivery { id: string; eventType: string; url: string; status: string; attempts: number; lastError: string | null; createdAt: string }

export const DIRO_METHODS = ['ideal', 'wero', 'bancontact', 'card', 'applepay', 'googlepay', 'sepa_debit'];

/** 1250 (minor units), "EUR" → "12.50 EUR". */
export function diroMoney(minor: number | null | undefined, currency: string): string {
  if (minor === null || minor === undefined) return '—';
  return `${(minor / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
}

export function diroStatus(s: string | null | undefined): string {
  if (!s) return '—';
  const w = s.replace(/_/g, ' ');
  return w.charAt(0).toUpperCase() + w.slice(1);
}

export function diroBadge(s: string | null | undefined): string {
  switch (s) {
    case 'paid': case 'refunded': case 'partially_refunded': case 'delivered': case 'applied': return 'published';
    case 'pending': case 'processing': case 'authorized': case 'open': case 'duplicate': case 'ignored': return 'changed';
    case 'failed': case 'expired': case 'disputed': case 'dead': case 'rejected': case 'lost': return 'danger';
    case 'cancelled': return 'archived';
    default: return '';
  }
}

// ---------------------------------------------------------------------- Live Chat types

export type ChatStatus = 'open' | 'pending' | 'resolved';
export interface ChatCustomer {
  externalUserId?: string; name: string; email?: string; locale?: string; platform: string; appVersion?: string; osVersion?: string;
  deviceModel?: string; metadata?: Record<string, string>;
}
export interface ChatMessage { id: string; conversationId: string; senderRole: 'customer' | 'agent' | 'system'; senderName: string; body: string; internal?: boolean; createdAt: string }
export interface ChatConversation {
  id: string; status: ChatStatus; subject?: string; customer: ChatCustomer; assignedAgent: string | null; unreadForAgent: number; unreadForCustomer: number;
  lastMessagePreview: string; lastMessageAt: string; createdAt: string; updatedAt: string;
}
export interface ChatSdkKey { id: string; name: string; prefix: string; createdBy: string; createdAt: string; lastUsedAt: string | null; revokedAt: string | null }
export interface ChatSummary { conversations: ChatConversation[]; counts: { open: number; pending: number; resolved: number; unread: number } }

export function chatStatusLabel(s: ChatStatus): string {
  return s === 'open' ? 'Open' : s === 'pending' ? 'Waiting' : 'Resolved';
}

// ---------------------------------------------------------------------- Website texts types

export interface SiteTextLanguage { code: string; name: string; nativeName: string; dir: 'ltr' | 'rtl'; enabled: boolean }
export interface SiteTextSnapshot {
  siteKey: string; defaultLanguage: string; languages: SiteTextLanguage[]; overrides: Record<string, Record<string, string>>;
  updatedAt: string | null; updatedBy: string | null;
}
export interface SiteTextCatalogue {
  sections: { id: string; label: string; description?: string | null }[] | null;
  fields: { key: string; section: string; label: string; multiline?: boolean | null }[] | null;
  defaults: Record<string, Record<string, string>> | null;
}
export interface SiteTextAdmin { snapshot: SiteTextSnapshot; catalogue: SiteTextCatalogue | null; catalogueAt: string | null }

export function payDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
}
