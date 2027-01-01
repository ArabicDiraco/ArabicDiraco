-- =============================================================================
-- TELEBEY NEXT LEVEL 14: Global Network Intelligence & Telemetry Schema (PG16)
-- Non-destructive additive migration compatible with TimescaleDB / ClickHouse export.
-- =============================================================================

CREATE SCHEMA IF NOT EXISTS netintel;

CREATE TABLE IF NOT EXISTS netintel.telemetry_samples (
  id TEXT PRIMARY KEY,
  dedup_key TEXT NOT NULL UNIQUE,
  provider_id TEXT NOT NULL,
  country CHAR(2) NOT NULL,
  network_id TEXT NOT NULL DEFAULT '',
  metric_type TEXT NOT NULL,
  metric_value DOUBLE PRECISION NOT NULL,
  measured_at TIMESTAMPTZ NOT NULL,
  data_source TEXT NOT NULL CHECK (data_source IN ('directly_measured', 'provider_reported', 'estimated')),
  measurement_method TEXT NOT NULL,
  confidence TEXT NOT NULL CHECK (confidence IN ('high', 'medium', 'low')),
  collection_status TEXT NOT NULL DEFAULT 'ok',
  retention_days INTEGER NOT NULL DEFAULT 90
);

CREATE TABLE IF NOT EXISTS netintel.network_incidents (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('P0', 'P1', 'P2', 'P3')),
  title TEXT NOT NULL,
  affected_providers JSONB NOT NULL,
  affected_countries JSONB NOT NULL,
  affected_services JSONB NOT NULL,
  detection_source TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open', 'investigating', 'mitigated', 'resolved')),
  owner TEXT NOT NULL DEFAULT 'noc-oncall',
  customer_impact TEXT NOT NULL DEFAULT '',
  root_cause TEXT NOT NULL DEFAULT '',
  resolution TEXT NOT NULL DEFAULT '',
  timeline JSONB NOT NULL DEFAULT '[]'::jsonb,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pg_netintel_tel_lookup ON netintel.telemetry_samples (provider_id, country, measured_at DESC);
CREATE INDEX IF NOT EXISTS idx_pg_netintel_inc_open ON netintel.network_incidents (status, severity, started_at DESC);
