-- =============================================================================
-- TELEBEY NEXT LEVEL 12: Multi-Tenant Enterprise & White-Label Schema + PG16 RLS
-- Non-destructive additive migration preserving all existing Telebey tables.
-- =============================================================================

CREATE SCHEMA IF NOT EXISTS enterprise;

CREATE TABLE IF NOT EXISTS enterprise.tenants (
  tenant_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL UNIQUE,
  company_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending_approval', 'active', 'suspended')),
  max_reseller_depth INTEGER NOT NULL DEFAULT 3 CHECK (max_reseller_depth BETWEEN 1 AND 3),
  max_customers INTEGER NOT NULL DEFAULT 50000,
  max_api_rpm INTEGER NOT NULL DEFAULT 600,
  assigned_providers JSONB NOT NULL DEFAULT '["firsty"]'::jsonb,
  platform_fee_minor BIGINT NOT NULL DEFAULT 99000,
  tx_fee_bps INTEGER NOT NULL DEFAULT 250,
  currency CHAR(3) NOT NULL DEFAULT 'SAR',
  data_residency TEXT NOT NULL CHECK (data_residency IN ('gcc-sa', 'gcc-ae', 'eu-central', 'global')),
  payment_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS enterprise.whitelabel_brands (
  tenant_id TEXT PRIMARY KEY REFERENCES enterprise.tenants(tenant_id) ON DELETE RESTRICT,
  brand_name TEXT NOT NULL,
  logo_url TEXT NOT NULL DEFAULT '',
  favicon_url TEXT NOT NULL DEFAULT '',
  primary_color CHAR(7) NOT NULL DEFAULT '#1F6FEB',
  secondary_color CHAR(7) NOT NULL DEFAULT '#0B1220',
  typography TEXT NOT NULL DEFAULT 'Inter, system-ui, sans-serif',
  languages JSONB NOT NULL DEFAULT '["en","ar"]'::jsonb,
  currencies JSONB NOT NULL DEFAULT '["SAR","AED","USD"]'::jsonb,
  support_email TEXT NOT NULL DEFAULT '',
  legal_pages JSONB NOT NULL DEFAULT '{}'::jsonb,
  email_templates JSONB NOT NULL DEFAULT '{}'::jsonb,
  mobile_app_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS enterprise.brand_domains (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES enterprise.tenants(tenant_id) ON DELETE RESTRICT,
  hostname TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('primary_web', 'customer_portal', 'esim_portal', 'support_portal')),
  verification_txt_name TEXT NOT NULL,
  verification_txt_value TEXT NOT NULL,
  cname_target TEXT NOT NULL DEFAULT 'edge.whitelabel.telebey.com',
  status TEXT NOT NULL DEFAULT 'pending_dns',
  ssl_status TEXT NOT NULL DEFAULT 'awaiting_domain_verification',
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS enterprise.tenant_products (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES enterprise.tenants(tenant_id) ON DELETE RESTRICT,
  base_plan_id TEXT NOT NULL,
  product_type TEXT NOT NULL,
  brand_product_name TEXT NOT NULL,
  brand_description TEXT NOT NULL DEFAULT '',
  country_coverage JSONB NOT NULL DEFAULT '[]'::jsonb,
  data_allowance_mb INTEGER NOT NULL,
  validity_days INTEGER NOT NULL,
  currency CHAR(3) NOT NULL,
  wholesale_cost_minor BIGINT NOT NULL CHECK (wholesale_cost_minor >= 0),
  retail_price_minor BIGINT NOT NULL CHECK (retail_price_minor >= wholesale_cost_minor),
  partner_margin_minor BIGINT NOT NULL,
  reseller_margin_pct NUMERIC(5,2) NOT NULL DEFAULT 10.00,
  assigned_provider_id TEXT NOT NULL,
  available BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS enterprise.tenant_customers (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES enterprise.tenants(tenant_id) ON DELETE RESTRICT,
  email_lower TEXT NOT NULL,
  full_name TEXT NOT NULL,
  country_code CHAR(2) NOT NULL,
  reseller_org_id TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, email_lower)
);

CREATE TABLE IF NOT EXISTS enterprise.tenant_api_credentials (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES enterprise.tenants(tenant_id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  environment TEXT NOT NULL CHECK (environment IN ('sandbox', 'production')),
  key_prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  scopes JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS enterprise.tenant_sales (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES enterprise.tenants(tenant_id) ON DELETE RESTRICT,
  tenant_customer_id TEXT NOT NULL REFERENCES enterprise.tenant_customers(id),
  tenant_product_id TEXT NOT NULL REFERENCES enterprise.tenant_products(id),
  reseller_org_id TEXT,
  currency CHAR(3) NOT NULL,
  retail_price_minor BIGINT NOT NULL,
  wholesale_cost_minor BIGINT NOT NULL,
  platform_fee_minor BIGINT NOT NULL,
  reseller_commission_minor BIGINT NOT NULL,
  partner_net_margin_minor BIGINT NOT NULL,
  journal_id TEXT NOT NULL,
  fraud_flag TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS enterprise.tenant_audit_logs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES enterprise.tenants(tenant_id) ON DELETE RESTRICT,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  resource TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- ROW-LEVEL SECURITY (RLS): Cryptographic database-layer tenant isolation.
-- Application middleware executes: SET LOCAL app.current_tenant_id = '<tenant_id>';
-- =============================================================================
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'whitelabel_brands',
    'brand_domains',
    'tenant_products',
    'tenant_customers',
    'tenant_api_credentials',
    'tenant_sales',
    'tenant_audit_logs'
  ]
  LOOP
    EXECUTE format('ALTER TABLE enterprise.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON enterprise.%I', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON enterprise.%I USING (tenant_id = current_setting(''app.current_tenant_id'', true) OR current_setting(''app.is_telebey_superadmin'', true) = ''true'')',
      tbl
    );
  END LOOP;
END $$;
