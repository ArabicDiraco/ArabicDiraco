-- =============================================================================
-- TELEBEY NEXT LEVEL 13: Global Telecom Marketplace & Wholesale Exchange (PG16)
-- Non-destructive additive migration preserving all existing retail & enterprise tables.
-- =============================================================================

CREATE SCHEMA IF NOT EXISTS marketplace;

CREATE TABLE IF NOT EXISTS marketplace.suppliers (
  id TEXT PRIMARY KEY,
  company_name TEXT NOT NULL,
  category TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  license_ref TEXT NOT NULL DEFAULT '',
  business_doc_ref TEXT NOT NULL DEFAULT '',
  supported_countries JSONB NOT NULL DEFAULT '[]'::jsonb,
  api_base_url TEXT NOT NULL DEFAULT '',
  webhook_url TEXT NOT NULL DEFAULT '',
  docs_url TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('pending_verification', 'verified', 'rejected', 'suspended')),
  uptime_pct NUMERIC(5,2) NOT NULL DEFAULT 99.50,
  activation_success_pct NUMERIC(5,2) NOT NULL DEFAULT 98.50,
  avg_latency_ms INTEGER NOT NULL DEFAULT 180,
  reliability_score NUMERIC(5,2) NOT NULL DEFAULT 92.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS marketplace.supplier_api_keys (
  id TEXT PRIMARY KEY,
  supplier_id TEXT NOT NULL REFERENCES marketplace.suppliers(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  key_prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS marketplace.products (
  id TEXT PRIMARY KEY,
  supplier_id TEXT NOT NULL REFERENCES marketplace.suppliers(id) ON DELETE RESTRICT,
  category_group TEXT NOT NULL CHECK (category_group IN ('esim', 'mobile_connectivity', 'roaming', 'enterprise_iot', 'messaging')),
  subcategory TEXT NOT NULL,
  name TEXT NOT NULL,
  country_coverage JSONB NOT NULL,
  network_coverage JSONB NOT NULL,
  technologies JSONB NOT NULL,
  data_allowance_mb INTEGER NOT NULL DEFAULT 0,
  validity_days INTEGER NOT NULL DEFAULT 30,
  speed_limit_mbps INTEGER,
  fair_usage_policy TEXT NOT NULL DEFAULT '',
  wholesale_price_minor BIGINT NOT NULL CHECK (wholesale_price_minor > 0),
  currency CHAR(3) NOT NULL DEFAULT 'EUR',
  min_order_qty INTEGER NOT NULL DEFAULT 1 CHECK (min_order_qty >= 1),
  available_units INTEGER NOT NULL DEFAULT 10000 CHECK (available_units >= 0),
  activation_method TEXT NOT NULL,
  commercial_models JSONB NOT NULL DEFAULT '["wholesale"]'::jsonb,
  contract_restrictions TEXT NOT NULL DEFAULT '',
  price_version INTEGER NOT NULL DEFAULT 1,
  available BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS marketplace.price_history (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES marketplace.products(id) ON DELETE RESTRICT,
  supplier_id TEXT NOT NULL REFERENCES marketplace.suppliers(id) ON DELETE RESTRICT,
  version INTEGER NOT NULL,
  previous_price_minor BIGINT NOT NULL,
  new_price_minor BIGINT NOT NULL,
  currency CHAR(3) NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  actor TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS marketplace.orders (
  id TEXT PRIMARY KEY,
  idempotency_key TEXT NOT NULL UNIQUE,
  buyer_id TEXT NOT NULL,
  buyer_type TEXT NOT NULL DEFAULT 'enterprise',
  supplier_id TEXT NOT NULL REFERENCES marketplace.suppliers(id) ON DELETE RESTRICT,
  product_id TEXT NOT NULL REFERENCES marketplace.products(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL CHECK (quantity >= 1),
  commercial_model TEXT NOT NULL DEFAULT 'wholesale',
  currency CHAR(3) NOT NULL,
  supplier_wholesale_total_minor BIGINT NOT NULL,
  platform_margin_minor BIGINT NOT NULL,
  buyer_total_minor BIGINT NOT NULL,
  tax_minor BIGINT NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL CHECK (payment_status IN ('pending', 'paid', 'failed', 'refunded')),
  provisioning_status TEXT NOT NULL CHECK (provisioning_status IN ('awaiting_payment', 'provisioned', 'failed')),
  routing_policy TEXT NOT NULL DEFAULT 'lowest_cost',
  settlement_journal_id TEXT,
  refunded_minor BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pg_mkt_products_cat ON marketplace.products (category_group, available);
CREATE INDEX IF NOT EXISTS idx_pg_mkt_orders_buyer ON marketplace.orders (buyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pg_mkt_orders_supplier ON marketplace.orders (supplier_id, created_at DESC);
