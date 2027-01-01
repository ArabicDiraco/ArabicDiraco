/**
 * Internal communication reliability primitives (Stage B):
 * - Circuit Breaker (CLOSED -> OPEN -> HALF_OPEN) per external service
 * - Exponential backoff with jitter retry helper
 * - Strict financial safety rule: NEVER retry financial operations without an Idempotency-Key
 */

export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

interface CircuitRecord {
  state: CircuitState;
  failures: number;
  successes: number;
  openedAt: number;
  lastError: string;
}

const circuits = new Map<string, CircuitRecord>();

export interface CircuitOptions {
  failureThreshold?: number;
  cooldownMs?: number;
}

function getCircuit(name: string): CircuitRecord {
  let rec = circuits.get(name);
  if (!rec) {
    rec = { state: 'CLOSED', failures: 0, successes: 0, openedAt: 0, lastError: '' };
    circuits.set(name, rec);
  }
  return rec;
}

export function resetCircuit(name?: string): void {
  if (name) circuits.delete(name);
  else circuits.clear();
}

export function circuitStatus(name: string, cooldownMs = 30_000) {
  const rec = getCircuit(name);
  if (rec.state === 'OPEN' && Date.now() - rec.openedAt >= cooldownMs) {
    rec.state = 'HALF_OPEN';
  }
  return { name, ...rec };
}

export function allCircuitStatuses() {
  return [...circuits.keys()].map((name) => circuitStatus(name));
}

export async function withCircuitBreaker<T>(
  name: string,
  fn: () => Promise<T>,
  opts: CircuitOptions = {}
): Promise<T> {
  const threshold = opts.failureThreshold ?? 5;
  const cooldownMs = opts.cooldownMs ?? 30_000;
  const rec = getCircuit(name);

  if (rec.state === 'OPEN') {
    if (Date.now() - rec.openedAt >= cooldownMs) {
      rec.state = 'HALF_OPEN';
    } else {
      throw new Error(`Circuit breaker "${name}" is OPEN (${rec.lastError || 'recent failures'}).`);
    }
  }

  try {
    const result = await fn();
    rec.failures = 0;
    rec.successes += 1;
    rec.state = 'CLOSED';
    rec.lastError = '';
    return result;
  } catch (err) {
    rec.failures += 1;
    rec.lastError = err instanceof Error ? err.message : String(err);
    if (rec.state === 'HALF_OPEN' || rec.failures >= threshold) {
      rec.state = 'OPEN';
      rec.openedAt = Date.now();
    }
    throw err;
  }
}

export interface RetryOptions {
  attempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  /** Financial operations MUST pass an idempotencyKey before retries are allowed. */
  isFinancial?: boolean;
  idempotencyKey?: string | null;
  shouldRetry?: (err: unknown) => boolean;
}

export async function withRetry<T>(fn: () => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  const attempts = Math.max(1, Math.min(6, opts.attempts ?? 3));
  if (opts.isFinancial && attempts > 1 && !(opts.idempotencyKey ?? '').trim()) {
    throw new Error('Refused to retry financial operation without an Idempotency-Key.');
  }

  const baseDelayMs = opts.baseDelayMs ?? 150;
  const maxDelayMs = opts.maxDelayMs ?? 4_000;
  let lastError: unknown;

  for (let i = 1; i <= attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (i >= attempts || (opts.shouldRetry && !opts.shouldRetry(err))) {
        throw err;
      }
      const jitter = Math.floor(Math.random() * 50);
      const delay = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, i - 1) + jitter);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw lastError;
}
