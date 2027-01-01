import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { openSite } from './kit/site.mjs';

let site, amal, admin;

before(async () => {
  site = await openSite({
    env: {
      SUPPLIER: 'mock',
      ALLOW_OPS_SIMULATION: '1'
    }
  });
  amal = site.member('amal');
  admin = site.admin();
});

after(() => site?.close());

test('OpenAPI 3.1 documents all Autonomous Ops Control Center (/ops/*) endpoints', async () => {
  const res = await site.ask('GET', '/api/v1/openapi.json');
  assert.equal(res.status, 200, res.text);
  for (const path of ['/ops', '/ops/incidents', '/ops/heal', '/ops/ai-analyze', '/ops/capacity', '/ops/dr', '/ops/security', '/ops/providers']) {
    assert.ok(res.json.paths[path], `OpenAPI missing ${path}`);
  }
});

test('Autonomous Infrastructure Control Center enforces RBAC and monitors all 12 core components', async () => {
  // CUSTOMER is denied access to all /api/v1/ops/* routes
  for (const route of ['/api/v1/ops', '/api/v1/ops/incidents', '/api/v1/ops/capacity', '/api/v1/ops/dr', '/api/v1/ops/security', '/api/v1/ops/providers']) {
    const denied = await site.ask('GET', route, { as: amal });
    assert.equal(denied.status, 403, `${route} must reject CUSTOMER with 403, got ${denied.status}`);
  }

  const ops = await site.ask('GET', '/api/v1/ops?probe=1', { as: admin });
  assert.equal(ops.status, 200, ops.text);
  assert.equal(ops.json.ok, true);
  assert.equal(ops.json.data.componentCount, 12);
  assert.equal(ops.json.data.components.length, 12);
  assert.ok(ops.json.data.overallHealthScore >= 0 && ops.json.data.overallHealthScore <= 100);

  for (const comp of ops.json.data.components) {
    assert.ok(comp.id && comp.name && comp.status);
    assert.equal(typeof comp.healthScore, 'number');
    assert.equal(typeof comp.cpuPct, 'number');
    assert.equal(typeof comp.memoryPct, 'number');
    assert.equal(typeof comp.diskPct, 'number');
    assert.equal(typeof comp.responseTimeMs, 'number');
    assert.equal(typeof comp.errorRatePct, 'number');
    assert.ok(comp.lastCheckedAt);
  }

  // Daily infrastructure health report
  const daily = await site.ask('GET', '/api/v1/ops?report=daily', { as: admin });
  assert.equal(daily.status, 200, daily.text);
  assert.equal(daily.json.data.reportType, 'daily_infrastructure_health');
  assert.equal(daily.json.data.monitoredComponents, 12);
});

test('3-Level Permission Model executes LEVEL_2 self-healing and blocks LEVEL_3 actions with 409 HUMAN_APPROVAL_REQUIRED', async () => {
  // LEVEL_2 controlled cache clear succeeds & logs audit record + resolved incident
  const l2 = await site.ask('POST', '/api/v1/ops/heal', {
    as: admin,
    body: {
      mode: 'heal',
      action: 'cache.clear_temp',
      target: 'cache-layer',
      reason: 'Staging latency test cache refresh'
    }
  });
  assert.equal(l2.status, 200, l2.text);
  assert.equal(l2.json.data.executed, true);
  assert.equal(l2.json.data.permissionLevel, 'LEVEL_2_CONTROLLED');
  assert.equal(l2.json.data.requiresHumanApproval, false);
  assert.ok(l2.json.data.actionRecord.id.startsWith('ACT-'));
  assert.ok(l2.json.data.incident.id.startsWith('INC-'));

  // LEVEL_2 safe async queue sweep succeeds
  const l2Queue = await site.ask('POST', '/api/v1/ops/heal', {
    as: admin,
    body: {
      mode: 'heal',
      action: 'queue.retry_safe_jobs',
      target: 'async-job-queue',
      reason: 'Retry due safe non-financial jobs'
    }
  });
  assert.equal(l2Queue.status, 200, l2Queue.text);
  assert.equal(l2Queue.json.data.executed, true);
  assert.equal(l2Queue.json.data.permissionLevel, 'LEVEL_2_CONTROLLED');

  // LEVEL_3 actions MUST be refused autonomously with 409 HUMAN_APPROVAL_REQUIRED
  for (const forbiddenAuto of ['database.restart', 'dns.modify', 'firewall.policy_change', 'secret.rotate', 'payment.config_modify']) {
    const blocked = await site.ask('POST', '/api/v1/ops/heal', {
      as: admin,
      body: {
        mode: 'heal',
        action: forbiddenAuto,
        target: 'production-core',
        reason: `Test autonomous block for ${forbiddenAuto}`
      }
    });
    assert.equal(blocked.status, 409, `${forbiddenAuto} must return 409, got ${blocked.status}: ${blocked.text}`);
    assert.equal(blocked.json.error.code, 'HUMAN_APPROVAL_REQUIRED');
    assert.equal(blocked.json.error.details.permissionLevel, 'LEVEL_3_HUMAN_APPROVAL');
    assert.ok(blocked.json.error.details.incidentId.startsWith('INC-'));
  }
});

test('AI Ops scrubs secrets from telemetry logs, detects anomalies, and tags recommendations with permission levels', async () => {
  const syntheticLiveKey = ['sk', 'live', 'shouldneverappear999'].join('_');
  const res = await site.ask('POST', '/api/v1/ops/ai-analyze', {
    as: admin,
    body: {
      errorLogs: [
        `SQLITE_BUSY: database is locked while using Bearer secret_token_12345 and ${syntheticLiveKey}`
      ],
      httpRequestsTotal: 200,
      http5xxCount: 25,
      httpAvgLatencyMs: 1200,
      providerErrors: 5,
      diskUsedPct: 93,
      authFailures: 40
    }
  });
  assert.equal(res.status, 200, res.text);
  assert.equal(res.json.data.secretsRedacted, true);
  assert.equal(res.json.data.overallSeverity, 'P0');
  assert.ok(res.json.data.anomaliesDetected >= 4);
  assert.ok(!res.text.includes('secret_token_12345'), 'AI Ops must never echo secrets');
  assert.ok(!res.text.includes(syntheticLiveKey), 'AI Ops must never echo live keys');

  const dbAnom = res.json.data.anomalies.find((a) => a.id === 'anom_db_saturation');
  assert.ok(dbAnom, 'Expected DB saturation anomaly');
  assert.equal(dbAnom.permissionLevel, 'LEVEL_3_HUMAN_APPROVAL');
  assert.equal(dbAnom.canAutoExecute, false);
});

test('Staging fault simulations verify detection time, controlled recovery, and Level 3 escalation', async () => {
  // API latency spike -> Level 2 cache recovery executed
  const simApi = await site.ask('POST', '/api/v1/ops/heal', {
    as: admin,
    body: { mode: 'simulate', scenario: 'api_latency_spike' }
  });
  assert.equal(simApi.status, 200, simApi.text);
  assert.equal(simApi.json.data.scenario, 'api_latency_spike');
  assert.ok(simApi.json.data.detectionTimeMs >= 0);
  assert.equal(simApi.json.data.healing.executed, true);

  // Database saturation -> Level 3 blocked (never auto-restarts DB)
  const simDb = await site.ask('POST', '/api/v1/ops/heal', {
    as: admin,
    body: { mode: 'simulate', scenario: 'database_saturation' }
  });
  assert.equal(simDb.status, 200, simDb.text);
  assert.equal(simDb.json.data.healing.executed, false);
  assert.equal(simDb.json.data.healing.requiresHumanApproval, true);
  assert.equal(simDb.json.data.healing.permissionLevel, 'LEVEL_3_HUMAN_APPROVAL');

  // Provider outage -> Level 2 circuit isolation & queueing
  const simProv = await site.ask('POST', '/api/v1/ops/heal', {
    as: admin,
    body: { mode: 'simulate', scenario: 'provider_outage' }
  });
  assert.equal(simProv.status, 200, simProv.text);
  assert.equal(simProv.json.data.healing.executed, true);
});

test('Incident lifecycle (P0–P3), Capacity Forecasting, DR Monitor, SecOps, and Provider Failover Safety Guard', async () => {
  // Create & update incident with resolution history
  const created = await site.ask('POST', '/api/v1/ops/incidents', {
    as: admin,
    body: {
      action: 'create',
      affectedComponent: 'telecom-providers',
      severity: 'P2',
      title: 'Staging latency elevation on mock carrier',
      errorDescription: 'Measured 950ms p95 probe latency in staging check'
    }
  });
  assert.equal(created.status, 201, created.text);
  const incId = created.json.data.incident.id;

  const resolved = await site.ask('POST', '/api/v1/ops/incidents', {
    as: admin,
    body: {
      action: 'update',
      incidentId: incId,
      recoveryStatus: 'resolved',
      rootCauseAnalysis: 'Transient sandbox network jitter',
      note: 'Latency returned below 50ms'
    }
  });
  assert.equal(resolved.status, 200, resolved.text);
  assert.equal(resolved.json.data.incident.recoveryStatus, 'resolved');
  assert.equal(resolved.json.data.incident.resolutionHistory.length, 2);

  // Capacity forecasting records real sample & returns 7d/30d projections
  const cap = await site.ask('GET', '/api/v1/ops/capacity', { as: admin });
  assert.equal(cap.status, 200, cap.text);
  assert.ok(cap.json.data.sampleCount >= 1);
  assert.ok(Array.isArray(cap.json.data.recommendations) && cap.json.data.recommendations.length >= 1);

  // DR monitor reports encryption, objectives, and alerts
  const dr = await site.ask('GET', '/api/v1/ops/dr', { as: admin });
  assert.equal(dr.status, 200, dr.text);
  assert.equal(dr.json.data.objectives.rtoMinutes, 15);
  assert.equal(dr.json.data.integrity.securityLogChainIntact, true);

  // SecOps confirms tamper-evident chain intact & no auto-blocking on unverified AI predictions
  const sec = await site.ask('GET', '/api/v1/ops/security', { as: admin });
  assert.equal(sec.status, 200, sec.text);
  assert.equal(sec.json.data.controls.tamperEvidentLogChainIntact, true);
  assert.equal(sec.json.data.controls.autoBlockOnAiPredictionDisabled, true);

  // Provider resilience & mid-transaction failover guard
  const prov = await site.ask('GET', '/api/v1/ops/providers?probe=1', { as: admin });
  assert.equal(prov.status, 200, prov.text);
  assert.equal(prov.json.data.activeProviderId, 'mock');
  assert.equal(prov.json.data.spnGate.verified, false);

  const failoverRefused = await site.ask('POST', '/api/v1/ops/providers', {
    as: admin,
    body: {
      fromProvider: 'firsty',
      toProvider: 'telnyx',
      hasActiveCustomerTransaction: true,
      capabilitiesCompatible: true,
      transactionState: 'provisioning_in_flight'
    }
  });
  assert.equal(failoverRefused.status, 200, failoverRefused.text);
  assert.equal(failoverRefused.json.data.allowed, false);
  assert.equal(failoverRefused.json.data.requiresHumanApproval, true);
  assert.match(failoverRefused.json.data.reason, /provisioning_in_flight/i);
});
