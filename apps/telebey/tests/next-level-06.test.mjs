import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { openSite } from './kit/site.mjs';

let site, amal, admin;

before(async () => {
  site = await openSite({ env: { SUPPLIER: 'mock' } });
  amal = site.member('amal');
  admin = site.admin();
});

after(() => site?.close());

test('OpenAPI 3.1 documents all Next Level 06 MVNO, SIM/eSIM, Usage, Roaming, NOC, and TMF635/638/641/677 endpoints', async () => {
  const res = await site.ask('GET', '/api/v1/openapi.json');
  assert.equal(res.status, 200, res.text);
  for (const p of [
    '/telecom/mvno',
    '/telecom/lifecycle',
    '/telecom/usage',
    '/telecom/roaming',
    '/telecom/noc',
    '/telecom/ai-intel',
    '/tmf/usageManagement/v4/usage',
    '/tmf/serviceInventory/v4/service',
    '/tmf/serviceOrdering/v4/serviceOrder',
    '/tmf/usageConsumption/v4/usageConsumptionReport'
  ]) {
    assert.ok(res.json.paths[p], `OpenAPI missing ${p}`);
  }
});

test('MVNO operator registry tracks country-specific MNOs, 2G/3G/4G/5G capabilities, and GSMA/Core governance', async () => {
  const sa5g = await site.ask('GET', '/api/v1/telecom/mvno?country=SA&tech=5G_SA');
  assert.equal(sa5g.status, 200, sa5g.text);
  assert.equal(sa5g.json.data.governance.ownMobileCoreLive, false);
  assert.equal(sa5g.json.data.governance.gsmaRspPolicy.certifiedSmdpProviderRequired, true);
  assert.ok(sa5g.json.data.operators.some((op) => op.mccMnc === '420-01'));

  // Admin can configure an additional licensed MNO entry dynamically
  const added = await site.ask('POST', '/api/v1/telecom/mvno', {
    as: admin,
    body: {
      id: 'mno_de_telekom',
      countryCode: 'DE',
      operatorName: 'Telekom Deutschland',
      mccMnc: '262-01',
      wholesaleProvider: 'firsty',
      supportedTechnologies: ['4G_LTE', '5G_NSA', '5G_SA']
    }
  });
  assert.equal(added.status, 200, added.text);
  assert.equal(added.json.data.operator.mccMnc, '262-01');
});

test('Physical SIM swap & GSMA eSIM RSP lifecycle enforce certified providers, EID validation, and state transitions', async () => {
  // Uncertified SM-DP+ provider MUST be rejected for eSIM provisioning
  const uncertified = await site.ask('POST', '/api/v1/telecom/lifecycle', {
    as: admin,
    body: {
      mode: 'provision',
      simKind: 'esim',
      iccid: '8996600111222333444',
      providerId: 'local_uncertified_smdp',
      countryCode: 'SA'
    }
  });
  assert.equal(uncertified.status, 400, uncertified.text);
  assert.match(uncertified.json.error.message, /GSMA SAS-SM/i);

  // Invalid EID format rejected
  const badEid = await site.ask('POST', '/api/v1/telecom/lifecycle', {
    as: admin,
    body: {
      mode: 'provision',
      simKind: 'esim',
      iccid: '8996600111222333444',
      eid: 'not-a-32-hex-eid',
      providerId: 'mock',
      countryCode: 'SA'
    }
  });
  assert.equal(badEid.status, 400);

  // Valid eSIM RSP lifecycle: profile_created -> released -> downloaded -> installed -> enabled -> disabled
  const validEid = '890490320050088826000123456789ab';
  const esim = await site.ask('POST', '/api/v1/telecom/lifecycle', {
    as: admin,
    body: {
      mode: 'provision',
      simKind: 'esim',
      iccid: '8996600111222333444',
      eid: validEid,
      providerId: 'mock',
      countryCode: 'SA',
      subscriberRef: 'sim_test_user_01'
    }
  });
  assert.equal(esim.status, 201, esim.text);
  assert.equal(esim.json.data.lifecycle.state, 'profile_created');

  for (const [action, expected] of [
    ['release', 'released'],
    ['download', 'downloaded'],
    ['install', 'installed'],
    ['activate', 'enabled'],
    ['suspend', 'disabled']
  ]) {
    const step = await site.ask('POST', '/api/v1/telecom/lifecycle', {
      as: admin,
      body: { mode: 'transition', iccid: '8996600111222333444', action }
    });
    assert.equal(step.status, 200, `${action}: ${step.text}`);
    assert.equal(step.json.data.lifecycle.state, expected);
  }

  // Physical SIM lifecycle + SIM replacement (swap)
  const psim = await site.ask('POST', '/api/v1/telecom/lifecycle', {
    as: admin,
    body: { mode: 'provision', simKind: 'physical', iccid: '8997100555666777888', providerId: 'mock', countryCode: 'AE' }
  });
  assert.equal(psim.status, 201, psim.text);

  const swapped = await site.ask('POST', '/api/v1/telecom/lifecycle', {
    as: admin,
    body: {
      mode: 'transition',
      iccid: '8997100555666777888',
      action: 'replace',
      replacementIccid: '8997100999888777666',
      note: 'Lost SIM swap'
    }
  });
  assert.equal(swapped.status, 200, swapped.text);
  assert.equal(swapped.json.data.lifecycle.state, 'replaced');
  assert.equal(swapped.json.data.lifecycle.replacedByIccid, '8997100999888777666');
});

test('Deduplicated real-time usage prevents double-charging, triggers threshold alerts, and exposes TMF635/TMF677 reports', async () => {
  const subId = 'sub_sim_usage_001';
  const cdr1 = {
    source: 'mock',
    eventId: 'cdr_evt_1001',
    subscriptionId: subId,
    iccid: '8996600111222333444',
    sessionId: 'sess_ksa_01',
    dataMb: 8500,
    voiceSec: 120,
    smsCount: 3,
    isRoaming: true,
    countryCode: 'AE',
    networkName: 'du',
    allowanceMb: 10000
  };

  // First ingestion charges 8500 MB (85% -> USAGE_80_WARNING)
  const first = await site.ask('POST', '/api/v1/telecom/usage', { as: admin, body: cdr1 });
  assert.equal(first.status, 201, first.text);
  assert.equal(first.json.data.deduplicated, false);
  assert.equal(first.json.data.balance.totalDataMb, 8500);
  assert.equal(first.json.data.balance.remainingDataMb, 1500);
  assert.equal(first.json.data.alertTriggered, 'USAGE_80_WARNING');

  // Exact duplicate CDR replay MUST NOT double-charge customer
  const dup = await site.ask('POST', '/api/v1/telecom/usage', { as: admin, body: cdr1 });
  assert.equal(dup.status, 200, dup.text);
  assert.equal(dup.json.data.deduplicated, true);
  assert.equal(dup.json.data.balance.totalDataMb, 8500);
  assert.equal(dup.json.data.balance.eventsCount, 1);

  // TMF635 Usage Management & TMF677 Usage Consumption Report
  const tmf635 = await site.ask('GET', `/api/v1/tmf/usageManagement/v4/usage?subscriptionId=${subId}`, { as: admin });
  assert.equal(tmf635.status, 200, tmf635.text);
  assert.equal(tmf635.json.data.standard, 'TMF635_UsageManagement_v4');
  assert.equal(tmf635.json.data.usage[0]['@type'], 'Usage');

  const tmf677 = await site.ask('GET', `/api/v1/tmf/usageConsumption/v4/usageConsumptionReport?subscriptionId=${subId}`, { as: admin });
  assert.equal(tmf677.status, 200, tmf677.text);
  assert.equal(tmf677.json.data.standard, 'TMF677_UsageConsumption_v4');
  assert.equal(tmf677.json.data.usageConsumptionReport.bucket[0].remainingValue.amount, 1500);
});

test('Roaming, TMF638/640/641, Telecom NOC dashboard, and read-only AI Network Intelligence work with strict RBAC', async () => {
  // Public roaming zones never claim unverified direct bilateral agreements
  const roam = await site.ask('GET', '/api/v1/telecom/roaming');
  assert.equal(roam.status, 200, roam.text);
  assert.equal(roam.json.data.directBilateralAgreementClaimed, false);
  assert.ok(roam.json.data.zones.length >= 5);

  const roamCtrl = await site.ask('POST', '/api/v1/telecom/roaming', {
    as: admin,
    body: { subscriptionId: 'sub_sim_usage_001', roamingEnabled: true, blockedCountries: ['KP'], dailyCapMb: 2048 }
  });
  assert.equal(roamCtrl.status, 200, roamCtrl.text);
  assert.equal(roamCtrl.json.data.control.dailyCapMb, 2048);

  // TMF641 Service Order + TMF640 Activation + TMF638 Service Inventory
  const tmf641 = await site.ask('POST', '/api/v1/tmf/serviceOrdering/v4/serviceOrder', {
    as: admin,
    body: { action: 'add', simKind: 'esim', iccid: '8996600222333444555', providerId: 'mock', countryCode: 'NL' }
  });
  assert.equal(tmf641.status, 201, tmf641.text);
  assert.equal(tmf641.json.data.serviceOrder['@type'], 'ServiceOrder');

  const tmf638 = await site.ask('GET', '/api/v1/tmf/serviceInventory/v4/service?iccid=8996600222333444555', { as: admin });
  assert.equal(tmf638.status, 200, tmf638.text);
  assert.equal(tmf638.json.data.service[0]['@type'], 'Service');

  // Customer is denied NOC & AI Network Intel (403)
  assert.equal((await site.ask('GET', '/api/v1/telecom/noc', { as: amal })).status, 403);
  assert.equal((await site.ask('POST', '/api/v1/telecom/ai-intel', { as: amal, body: { focus: 'abnormal_usage' } })).status, 403);

  // Admin NOC dashboard
  const noc = await site.ask('GET', '/api/v1/telecom/noc?probe=1', { as: admin });
  assert.equal(noc.status, 200, noc.text);
  assert.ok(noc.json.data.networkAvailability.totalConfiguredOperators >= 9);
  assert.equal(noc.json.data.usageSynchronization.deduplicationProtected, true);
  assert.equal(noc.json.data.roamingOperations.directBilateralClaimed, false);

  // AI Network Intelligence detects abnormal roaming usage spike while masking IDs and modifying nothing
  const ai = await site.ask('POST', '/api/v1/telecom/ai-intel', {
    as: admin,
    body: { focus: 'abnormal_usage' }
  });
  assert.equal(ai.status, 200, ai.text);
  assert.equal(ai.json.data.readOnly, true);
  assert.equal(ai.json.data.simCredentialsModified, false);
  assert.equal(ai.json.data.networkConfigModified, false);
  assert.equal(ai.json.data.financialRecordsModified, false);
  assert.ok(ai.json.data.riskSignals.length >= 1);
});
