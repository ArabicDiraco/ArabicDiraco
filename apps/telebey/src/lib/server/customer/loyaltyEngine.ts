import { createHash, randomUUID } from 'node:crypto';
import { getDb } from '../telebeyStore';

/**
 * Customer Loyalty & Anti-Abuse Referral Engine (Next Level 11 — Section 10).
 *
 * Governance & Regulatory Compliance:
 * - Rewards are strictly non-monetary loyalty points / promotional data perks until a formal
 *   financial & regulatory assessment approves monetary or stored-value credits.
 * - Prevents self-referrals, duplicate referrals per referred account (`UNIQUE (referred_user_id)`),
 *   and enforces monthly velocity limits (`MAX_MONTHLY_REFERRALS = 10`).
 */

export type LoyaltyTier = 'Explorer' | 'Voyager' | 'Global Pro';

export interface LoyaltyAccountProfile {
  userId: string;
  referralCode: string;
  tier: LoyaltyTier;
  pointsBalance: number;
  bonusDataMbEarned: number;
  monetaryWalletRewardsEnabled: false;
  regulatoryNotice: string;
  rules: {
    pointsPerVerifiedReferral: number;
    bonusDataMbPerVerifiedReferral: number;
    maxMonthlyReferrals: number;
    selfReferralAllowed: false;
    duplicateRewardAllowed: false;
  };
  referrals: Array<{
    id: string;
    referredMaskedEmail: string;
    status: 'pending_verification' | 'eligible' | 'rejected';
    pointsPending: number;
    bonusDataMbPending: number;
    createdAt: string;
  }>;
}

const MAX_MONTHLY_REFERRALS = 10;
const POINTS_PER_REFERRAL = 250;
const BONUS_DATA_MB_PER_REFERRAL = 1024;

let ready: Promise<unknown> | null = null;

async function ensureLoyaltyTables() {
  const db = await getDb();
  ready ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_loyalty_accounts (
          user_id TEXT PRIMARY KEY,
          email_lower TEXT NOT NULL,
          referral_code TEXT NOT NULL UNIQUE,
          points_balance INTEGER NOT NULL DEFAULT 0,
          bonus_data_mb INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS telebey_loyalty_referrals (
          id TEXT PRIMARY KEY,
          referrer_user_id TEXT NOT NULL,
          referred_user_id TEXT NOT NULL UNIQUE,
          referred_email_lower TEXT NOT NULL,
          referral_code TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending_verification',
          points_awarded INTEGER NOT NULL DEFAULT 0,
          bonus_data_mb INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_loyalty_ref_owner ON telebey_loyalty_referrals (referrer_user_id, created_at DESC)'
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

function makeCode(userId: string) {
  const digest = createHash('sha256').update(`telebey-ref:${userId}`).digest('hex').slice(0, 8).toUpperCase();
  return `TB-${digest}`;
}

function computeTier(points: number): LoyaltyTier {
  if (points >= 2000) return 'Global Pro';
  if (points >= 500) return 'Voyager';
  return 'Explorer';
}

function maskEmail(email: string) {
  const [local, domain] = email.split('@');
  if (!domain) return '***';
  return `${local.slice(0, 2)}***@${domain}`;
}

async function ensureAccountRow(userId: string, email: string) {
  const db = await ensureLoyaltyTables();
  const existing = await db.execute({ sql: 'SELECT * FROM telebey_loyalty_accounts WHERE user_id = ?', args: [userId] });
  if (existing.rows[0]) return existing.rows[0];

  const code = makeCode(userId);
  const now = new Date().toISOString();
  await db.execute({
    sql: 'INSERT OR IGNORE INTO telebey_loyalty_accounts (user_id, email_lower, referral_code, points_balance, bonus_data_mb, created_at) VALUES (?, ?, ?, 0, 0, ?)',
    args: [userId, email.toLowerCase(), code, now]
  });
  const after = await db.execute({ sql: 'SELECT * FROM telebey_loyalty_accounts WHERE user_id = ?', args: [userId] });
  return after.rows[0];
}

export async function getCustomerLoyaltyProfile(userId: string, email: string): Promise<LoyaltyAccountProfile> {
  const db = await ensureLoyaltyTables();
  const acct = await ensureAccountRow(userId, email);
  const refs = await db.execute({
    sql: 'SELECT * FROM telebey_loyalty_referrals WHERE referrer_user_id = ? ORDER BY created_at DESC LIMIT 30',
    args: [userId]
  });

  const pointsBalance = Number(acct?.points_balance ?? 0);
  const bonusDataMbEarned = Number(acct?.bonus_data_mb ?? 0);

  return {
    userId,
    referralCode: String(acct?.referral_code ?? makeCode(userId)),
    tier: computeTier(pointsBalance),
    pointsBalance,
    bonusDataMbEarned,
    monetaryWalletRewardsEnabled: false,
    regulatoryNotice: 'Telebey loyalty rewards are non-monetary promotional points and data perks only; monetary cash/wallet rewards remain disabled pending regulatory review.',
    rules: {
      pointsPerVerifiedReferral: POINTS_PER_REFERRAL,
      bonusDataMbPerVerifiedReferral: BONUS_DATA_MB_PER_REFERRAL,
      maxMonthlyReferrals: MAX_MONTHLY_REFERRALS,
      selfReferralAllowed: false,
      duplicateRewardAllowed: false
    },
    referrals: refs.rows.map((r) => ({
      id: String(r.id),
      referredMaskedEmail: maskEmail(String(r.referred_email_lower)),
      status: String(r.status) as 'pending_verification' | 'eligible' | 'rejected',
      pointsPending: Number(r.points_awarded ?? 0),
      bonusDataMbPending: Number(r.bonus_data_mb ?? 0),
      createdAt: String(r.created_at)
    }))
  };
}

export async function applyReferralCode(input: {
  referredUserId: string;
  referredEmail: string;
  referralCode: string;
}) {
  const db = await ensureLoyaltyTables();
  const code = input.referralCode.trim().toUpperCase();
  if (!/^TB-[A-Z0-9]{6,12}$/.test(code)) {
    throw new Error('INVALID_REFERRAL_CODE: Referral code format is invalid.');
  }

  const referrerRes = await db.execute({ sql: 'SELECT * FROM telebey_loyalty_accounts WHERE referral_code = ?', args: [code] });
  const referrer = referrerRes.rows[0];
  if (!referrer) {
    throw new Error('REFERRAL_CODE_NOT_FOUND: Referral code does not match an active member.');
  }

  const referrerUserId = String(referrer.user_id);
  const referrerEmail = String(referrer.email_lower);
  if (referrerUserId === input.referredUserId || referrerEmail === input.referredEmail.toLowerCase()) {
    throw new Error('SELF_REFERRAL_BLOCKED: You cannot apply your own referral code.');
  }

  const dupRes = await db.execute({
    sql: 'SELECT id FROM telebey_loyalty_referrals WHERE referred_user_id = ?',
    args: [input.referredUserId]
  });
  if (dupRes.rows[0]) {
    throw new Error('DUPLICATE_REFERRAL_BLOCKED: A referral has already been claimed for this account.');
  }

  const monthCutoff = new Date(Date.now() - 30 * 86400 * 1000).toISOString();
  const velocityRes = await db.execute({
    sql: 'SELECT COUNT(*) AS c FROM telebey_loyalty_referrals WHERE referrer_user_id = ? AND created_at >= ?',
    args: [referrerUserId, monthCutoff]
  });
  if (Number(velocityRes.rows[0]?.c ?? 0) >= MAX_MONTHLY_REFERRALS) {
    throw new Error('REFERRAL_VELOCITY_LIMIT: Referrer has reached the monthly referral limit.');
  }

  const id = `ref_${randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  await db.execute({
    sql: `INSERT INTO telebey_loyalty_referrals
      (id, referrer_user_id, referred_user_id, referred_email_lower, referral_code, status, points_awarded, bonus_data_mb, created_at)
      VALUES (?, ?, ?, ?, ?, 'pending_verification', ?, ?, ?)`,
    args: [
      id,
      referrerUserId,
      input.referredUserId,
      input.referredEmail.toLowerCase(),
      code,
      POINTS_PER_REFERRAL,
      BONUS_DATA_MB_PER_REFERRAL,
      now
    ]
  });

  return {
    referralId: id,
    referralCode: code,
    status: 'pending_verification',
    rewardType: 'non_monetary_points_and_data_perk',
    pendingPoints: POINTS_PER_REFERRAL,
    pendingBonusDataMb: BONUS_DATA_MB_PER_REFERRAL,
    eligibilityRule: 'Non-monetary loyalty points and 1 GB bonus data unlock once the referred account completes an eligible paid plan activation.'
  };
}
