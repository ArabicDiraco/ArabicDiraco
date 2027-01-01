import { randomUUID } from 'node:crypto';
import { getDb } from '../telebeyStore';
import { normalizeCurrency, type SupportedCurrency } from './multiCurrency';

/**
 * Immutable Double-Entry Financial Ledger (Next Level 07 — Section 4).
 *
 * Accounting Invariant:
 *   Every journal MUST satisfy: SUM(debit_minor) === SUM(credit_minor) > 0
 *   Balances are ALWAYS computed from immutable journal lines — never directly edited.
 */

export type LedgerAccountType = 'ASSET' | 'LIABILITY' | 'REVENUE' | 'EXPENSE';

export interface JournalLineInput {
  accountCode: string; // e.g., 'ASSET:GATEWAY:STRIPE', 'LIABILITY:WALLET:user_123'
  accountType: LedgerAccountType;
  debitMinor: number;
  creditMinor: number;
}

export interface JournalEntry {
  id: string;
  referenceId: string;
  referenceType: string;
  currency: SupportedCurrency;
  status: 'posted' | 'reversed';
  description: string;
  actor: string;
  createdAt: string;
  lines: (JournalLineInput & { id: string })[];
}

let ready: Promise<unknown> | null = null;

async function ensureLedgerTables() {
  const db = await getDb();
  ready ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_gl_journals (
          id TEXT PRIMARY KEY,
          reference_id TEXT NOT NULL,
          reference_type TEXT NOT NULL,
          currency TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'posted',
          description TEXT NOT NULL DEFAULT '',
          actor TEXT NOT NULL,
          created_at TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS telebey_gl_lines (
          id TEXT PRIMARY KEY,
          journal_id TEXT NOT NULL,
          account_code TEXT NOT NULL,
          account_type TEXT NOT NULL,
          currency TEXT NOT NULL,
          debit_minor INTEGER NOT NULL DEFAULT 0,
          credit_minor INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_gl_lines_acct ON telebey_gl_lines (account_code, currency)',
        'CREATE INDEX IF NOT EXISTS idx_telebey_gl_journals_ref ON telebey_gl_journals (reference_type, reference_id)'
      ],
      'write'
    )
    .catch((err) => {
      ready = null;
      throw err;
    });
  await ready;
  return db;
}

/** Atomically posts a balanced double-entry journal entry. Throws if debits !== credits. */
export async function postDoubleEntryJournal(input: {
  referenceId: string;
  referenceType: string;
  currency: SupportedCurrency | string;
  description: string;
  actor: string;
  lines: JournalLineInput[];
}): Promise<JournalEntry> {
  const currency = normalizeCurrency(input.currency);
  if (!Array.isArray(input.lines) || input.lines.length < 2) {
    throw new Error('Double-entry journal requires at least two lines (debit and credit).');
  }

  let totalDebits = 0;
  let totalCredits = 0;
  for (const l of input.lines) {
    const d = Math.floor(l.debitMinor);
    const c = Math.floor(l.creditMinor);
    if (d < 0 || c < 0 || (d > 0 && c > 0) || (d === 0 && c === 0)) {
      throw new Error(`Invalid ledger line for ${l.accountCode}: each line must carry either a positive debit or a positive credit.`);
    }
    totalDebits += d;
    totalCredits += c;
  }

  if (totalDebits <= 0 || totalDebits !== totalCredits) {
    throw new Error(`Unbalanced double-entry journal rejected: debits (${totalDebits}) !== credits (${totalCredits}).`);
  }

  const db = await ensureLedgerTables();
  const id = `jrn_${randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();
  const fullLines = input.lines.map((l, idx) => ({
    ...l,
    debitMinor: Math.floor(l.debitMinor),
    creditMinor: Math.floor(l.creditMinor),
    id: `${id}_L${idx + 1}`
  }));

  await db.batch(
    [
      {
        sql: `INSERT INTO telebey_gl_journals (id, reference_id, reference_type, currency, status, description, actor, created_at)
          VALUES (?, ?, ?, ?, 'posted', ?, ?, ?)`,
        args: [id, input.referenceId.slice(0, 120), input.referenceType.slice(0, 60), currency, input.description.slice(0, 500), input.actor.slice(0, 120), now]
      },
      ...fullLines.map((l) => ({
        sql: `INSERT INTO telebey_gl_lines (id, journal_id, account_code, account_type, currency, debit_minor, credit_minor, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [l.id, id, l.accountCode, l.accountType, currency, l.debitMinor, l.creditMinor, now]
      }))
    ],
    'write'
  );

  return {
    id,
    referenceId: input.referenceId,
    referenceType: input.referenceType,
    currency,
    status: 'posted',
    description: input.description,
    actor: input.actor,
    createdAt: now,
    lines: fullLines
  };
}

/**
 * Computes account balance strictly from immutable journal lines.
 * Liability/Revenue accounts carry credit-normal balance (credits - debits).
 * Asset/Expense accounts carry debit-normal balance (debits - credits).
 */
export async function getLedgerAccountBalance(accountCode: string, currency: SupportedCurrency, normalSide: 'debit' | 'credit' = 'credit') {
  const db = await ensureLedgerTables();
  const res = await db.execute({
    sql: `SELECT COALESCE(SUM(debit_minor), 0) AS debits, COALESCE(SUM(credit_minor), 0) AS credits, COUNT(*) AS entries
      FROM telebey_gl_lines WHERE account_code = ? AND currency = ?`,
    args: [accountCode, currency]
  });
  const debits = Number(res.rows[0]?.debits ?? 0);
  const credits = Number(res.rows[0]?.credits ?? 0);
  const balanceMinor = normalSide === 'credit' ? credits - debits : debits - credits;
  return { accountCode, currency, debitsMinor: debits, creditsMinor: credits, balanceMinor, entries: Number(res.rows[0]?.entries ?? 0) };
}

/** Trial balance integrity check: global SUM(debits) MUST equal SUM(credits) for every currency. */
export async function getTrialBalance() {
  const db = await ensureLedgerTables();
  const res = await db.execute(
    'SELECT currency, COALESCE(SUM(debit_minor), 0) AS debits, COALESCE(SUM(credit_minor), 0) AS credits, COUNT(*) AS line_count FROM telebey_gl_lines GROUP BY currency'
  );
  const byCurrency = res.rows.map((r) => {
    const debits = Number(r.debits);
    const credits = Number(r.credits);
    return {
      currency: String(r.currency),
      debitsMinor: debits,
      creditsMinor: credits,
      balanced: debits === credits,
      lineCount: Number(r.line_count)
    };
  });
  return {
    checkedAt: new Date().toISOString(),
    allCurrenciesBalanced: byCurrency.every((c) => c.balanced),
    byCurrency
  };
}

export async function listRecentJournals(opts: { accountCode?: string; limit?: number } = {}) {
  const db = await ensureLedgerTables();
  const limit = Math.min(Math.max(opts.limit ?? 30, 1), 100);
  const res = opts.accountCode
    ? await db.execute({
        sql: `SELECT j.* FROM telebey_gl_journals j
          INNER JOIN telebey_gl_lines l ON l.journal_id = j.id
          WHERE l.account_code = ?
          GROUP BY j.id ORDER BY j.created_at DESC LIMIT ?`,
        args: [opts.accountCode, limit]
      })
    : await db.execute({ sql: 'SELECT * FROM telebey_gl_journals ORDER BY created_at DESC LIMIT ?', args: [limit] });

  const out: JournalEntry[] = [];
  for (const r of res.rows) {
    const linesRes = await db.execute({ sql: 'SELECT * FROM telebey_gl_lines WHERE journal_id = ? ORDER BY id ASC', args: [String(r.id)] });
    out.push({
      id: String(r.id),
      referenceId: String(r.reference_id),
      referenceType: String(r.reference_type),
      currency: String(r.currency) as SupportedCurrency,
      status: String(r.status) as 'posted' | 'reversed',
      description: String(r.description ?? ''),
      actor: String(r.actor),
      createdAt: String(r.created_at),
      lines: linesRes.rows.map((l) => ({
        id: String(l.id),
        accountCode: String(l.account_code),
        accountType: String(l.account_type) as LedgerAccountType,
        debitMinor: Number(l.debit_minor),
        creditMinor: Number(l.credit_minor)
      }))
    });
  }
  return out;
}
