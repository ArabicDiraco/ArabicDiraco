import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import {
  ingestTelemetrySample,
  listTelemetrySamples,
  type TelemetryConfidence,
  type TelemetryDataSource,
  type TelemetryMeasurementMethod,
  type TelemetryMetricType
} from '$lib/server/netintel/telemetryAndScoring';

/** GET /api/v1/netintel/telemetry — List normalized network telemetry samples (Admin/NOC RBAC). */
export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:metrics') && !canLocals(event.locals, 'providers:read')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires NOC/Admin telemetry permission.');
  }
  const samples = await listTelemetrySamples({
    providerId: event.url.searchParams.get('provider'),
    country: event.url.searchParams.get('country'),
    limit: Number(event.url.searchParams.get('limit') ?? '100') || 100
  });
  return v1Ok(event, { count: samples.length, samples }, 200, { 'cache-control': 'private, no-store' });
};

/** POST /api/v1/netintel/telemetry — Ingest deduplicated, secret-scrubbed normalized telemetry sample. */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:metrics') && !canLocals(event.locals, 'providers:manage')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires NOC/Admin telemetry ingestion permission.');
  }
  const body = (await event.request.json().catch(() => ({}))) as {
    dedupKey?: string;
    providerId?: string;
    country?: string;
    networkId?: string;
    metricType?: TelemetryMetricType;
    metricValue?: number;
    timestamp?: string;
    dataSource?: TelemetryDataSource;
    measurementMethod?: TelemetryMeasurementMethod;
    confidence?: TelemetryConfidence;
    collectionStatus?: 'ok' | 'partial' | 'stale';
    retentionDays?: number;
  };
  if (!body.providerId || !body.country || !body.metricType || body.metricValue === undefined || !body.dataSource || !body.measurementMethod) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'providerId, country, metricType, metricValue, dataSource, and measurementMethod are required.');
  }

  const res = await ingestTelemetrySample({
    dedupKey: body.dedupKey,
    providerId: body.providerId,
    country: body.country,
    networkId: body.networkId,
    metricType: body.metricType,
    metricValue: body.metricValue,
    timestamp: body.timestamp,
    dataSource: body.dataSource,
    measurementMethod: body.measurementMethod,
    confidence: body.confidence,
    collectionStatus: body.collectionStatus,
    retentionDays: body.retentionDays
  });
  return v1Ok(event, res, res.deduplicated ? 200 : 201, { 'cache-control': 'private, no-store' });
};
