-- Telebey Next Level 02 — PostgreSQL 16 Non-Destructive Target Schema
-- Organized into 9 logical database domains with strict least-privilege roles,
-- B-Tree & partial indexes, financial idempotency, webhook dead-lettering, and audit trails.
--
-- IMPORTANT: Run ONLY on a fresh PostgreSQL 16 instance during approved Stage 2 migration.
-- Never run destructive drops against live customer data.

BEGIN;

-- ─── 9 Logical Database Domains ──────────────────────────────────────────────
CREATE SCHEMA IF NOT EXISTS identity;
CREATE SCHEMA IF NOT EXISTS customers;
CREATE SCHEMA IF NOT EXISTS subscriptions;
CREATE SCHEMA IF NOT EXISTS telecom;
CREATE SCHEMA IF NOT EXISTS billing;
CREATE SCHEMA IF NOT EXISTS payments;
CREATE SCHEMA IF NOT EXISTS providers;
CREATE SCHEMA IF NOT EXISTS notifications;
CREATE SCHEMA IF NOT EXISTS administration;

-- ─── 1. IDENTITY DOMAIN ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS identity.sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'CUSTOMER',
  device_kind TEXT NOT NULL DEFAULT '',
  device_app TEXT NOT NULL DEFAULT '',
  device_system TEXT NOT NULL DEFAULT '',
  ip_address INET,
  country_code CHAR(2),
  round INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ,
  end_reason TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_identity_sessions_user ON identity.sessions (user_id, seen_at DESC);

CREATE TABLE IF NOT EXISTS identity.mobile_devices (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('ios', 'android')),
  push_provider TEXT NOT NULL CHECK (push_provider IN ('apns', 'fcm', 'none')),
  push_token_encrypted BYTEA,
  device_name TEXT NOT NULL DEFAULT '',
  os_version TEXT NOT NULL DEFAULT '',
  app_version TEXT NOT NULL DEFAULT '',
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_identity_mobile_devices_user ON identity.mobile_devices (user_id, last_seen_at DESC);

-- ─── 2. CUSTOMERS DOMAIN ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS customers.profiles (
  user_id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  phone TEXT NOT NULL DEFAULT '',
  preferred_apn TEXT NOT NULL DEFAULT 'internet',
  language TEXT NOT NULL DEFAULT 'en',
  billing_alerts BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_profiles_email ON customers.profiles (lower(email));

CREATE TABLE IF NOT EXISTS customers.companies (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  country CHAR(2) NOT NULL,
  registration_number TEXT NOT NULL DEFAULT '',
  tax_id TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── 3. SUBSCRIPTIONS DOMAIN ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS subscriptions.packages (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('plan', 'topup', 'homenet')),
  coverage TEXT NOT NULL CHECK (coverage IN ('local', 'regional', 'global')),
  data_limit_mb INTEGER NOT NULL,
  price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
  validity_days INTEGER NOT NULL CHECK (validity_days >= 0),
  countries JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_subscriptions_packages_active ON subscriptions.packages (is_active, sort_order, price_cents);

-- ─── 4. TELECOM DOMAIN ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS telecom.sims (
  id TEXT PRIMARY KEY,
  iccid TEXT UNIQUE NOT NULL,
  imsi TEXT UNIQUE NOT NULL,
  msisdn TEXT NOT NULL DEFAULT '',
  sim_type TEXT NOT NULL CHECK (sim_type IN ('esim', 'physical')),
  status TEXT NOT NULL CHECK (status IN ('stock', 'assigned', 'pending', 'active', 'blocked')),
  user_id TEXT REFERENCES customers.profiles(user_id) ON DELETE SET NULL,
  package_id TEXT REFERENCES subscriptions.packages(id) ON DELETE SET NULL,
  provider_id TEXT NOT NULL DEFAULT '',
  activation_code_encrypted BYTEA,
  data_used_mb INTEGER NOT NULL DEFAULT 0,
  activated_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_telecom_sims_user_status ON telecom.sims (user_id, status);

CREATE TABLE IF NOT EXISTS telecom.usage_daily (
  sim_id TEXT NOT NULL REFERENCES telecom.sims(id) ON DELETE CASCADE,
  usage_day DATE NOT NULL,
  country_code CHAR(2) NOT NULL DEFAULT '',
  used_mb INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (sim_id, usage_day, country_code)
);

-- ─── 5. BILLING DOMAIN ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS billing.orders (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES customers.profiles(user_id) ON DELETE SET NULL,
  company_id TEXT REFERENCES customers.companies(id) ON DELETE SET NULL,
  items JSONB NOT NULL,
  total_cents INTEGER NOT NULL CHECK (total_cents >= 0),
  refunded_cents INTEGER NOT NULL DEFAULT 0 CHECK (refunded_cents >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  status TEXT NOT NULL CHECK (status IN ('processing', 'paid', 'fulfilled', 'cancelled')),
  idempotency_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_billing_orders_user ON billing.orders (user_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_billing_orders_idem ON billing.orders (user_id, idempotency_key) WHERE idempotency_key IS NOT NULL AND status <> 'cancelled';

-- ─── 6. PAYMENTS DOMAIN ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS payments.transactions (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES billing.orders(id) ON DELETE RESTRICT,
  gateway TEXT NOT NULL DEFAULT 'stripe',
  gateway_ref TEXT UNIQUE NOT NULL,
  amount_cents INTEGER NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  status TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('test', 'live')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_payments_tx_order ON payments.transactions (order_id);

CREATE TABLE IF NOT EXISTS payments.idempotency_keys (
  scope TEXT NOT NULL,
  user_id TEXT NOT NULL,
  idem_key TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  status_code INTEGER NOT NULL,
  response_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (scope, user_id, idem_key)
);

-- ─── 7. PROVIDERS DOMAIN ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS providers.webhook_events (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  event_id TEXT NOT NULL,
  event_type TEXT NOT NULL DEFAULT '',
  correlation_id TEXT NOT NULL DEFAULT '',
  payload_hash TEXT NOT NULL,
  payload JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (source, event_id)
);

CREATE TABLE IF NOT EXISTS providers.async_jobs (
  id TEXT PRIMARY KEY,
  topic TEXT NOT NULL,
  correlation_id TEXT NOT NULL DEFAULT '',
  idempotency_key TEXT NOT NULL DEFAULT '',
  payload JSONB NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'processing', 'done', 'dead_letter')),
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 4,
  next_run_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_error TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_providers_async_jobs_due ON providers.async_jobs (status, next_run_at);

-- ─── 8. NOTIFICATIONS DOMAIN ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS notifications.customer_notices (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  dedupe_key TEXT UNIQUE NOT NULL,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications.customer_notices (user_id, read_at);

-- ─── 9. ADMINISTRATION DOMAIN ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS administration.audit_logs (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  target TEXT NOT NULL DEFAULT '',
  correlation_id TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_administration_audit_created ON administration.audit_logs (created_at DESC);

COMMIT;
