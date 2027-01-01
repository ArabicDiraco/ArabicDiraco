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

test('OpenAPI 3.1 documents all Next Level 07 Financial Infrastructure (/finance/*) endpoints', async () => {
  const res = await site.ask('GET', '/api/v1/openapi.json');
  assert.equal(res.status, 200, res.text);
  for (const p of [
    '/finance/payments',
    '/finance/wallet',
    '/finance/ledger',
    '/finance/usage-billing',
    '/finance/invoices',
    '/finance/reconciliation',
    '/finance/ai-intel'
  ]) {
    assert.ok(res.json.paths[p], `OpenAPI missing ${p}`);
  }
});

test('Payment Orchestrator routes KSA mada to Moyasar, rejects raw PAN/CVV (PCI DSS), and supports capture + partial refund', async () => {
  const cat = await site.ask('GET', '/api/v1/finance/payments');
  assert.equal(cat.status, 200, cat.text);
  assert.equal(cat.json.data.gateways.length, 8);

  // PCI DSS: Raw card number / CVV MUST be rejected with 400 PCI_RAW_CARD_DATA_PROHIBITED
  const pciFail = await site.ask('POST', '/api/v1/finance/payments', {
    as: amal,
    headers: { 'idempotency-key': 'pci_reject_test_001' },
    body: {
      mode: 'initiate',
      countryCode: 'SA',
      currency: 'SAR',
      amountMinor: 5000,
      cardNumber: '4111111111111111',
      cvv: '123'
    }
  });
  assert.equal(pciFail.status, 400, pciFail.text);
  assert.equal(pciFail.json.error.code, 'PCI_RAW_CARD_DATA_PROHIBITED');

  // Saudi Arabia mada payment auto-routes to SAMA-licensed Moyasar (not Stripe!)
  const saPay = await site.ask('POST', '/api/v1/finance/payments', {
    as: amal,
    headers: { 'idempotency-key': 'sa_mada_idem_0001' },
    body: { mode: 'initiate', countryCode: 'SA', currency: 'SAR', amountMinor: 10000, paymentMethod: 'mada' }
  });
  assert.equal(saPay.status, 201, saPay.text);
  assert.equal(saPay.json.data.intent.gatewayId, 'moyasar');
  const piId = saPay.json.data.intent.id;

  // Idempotent replay returns exact same intent
  const replay = await site.ask('POST', '/api/v1/finance/payments', {
    as: amal,
    headers: { 'idempotency-key': 'sa_mada_idem_0001' },
    body: { mode: 'initiate', countryCode: 'SA', currency: 'SAR', amountMinor: 10000, paymentMethod: 'mada' }
  });
  assert.equal(replay.status, 200);
  assert.equal(replay.headers.get('x-idempotent-replayed'), 'true');
  assert.equal(replay.json.data.intent.id, piId);

  // Capture -> Partial Refund -> Full Refund
  const cap = await site.ask('POST', '/api/v1/finance/payments', {
    as: admin,
    body: { mode: 'transition', paymentId: piId, action: 'capture' }
  });
  assert.equal(cap.status, 200, cap.text);
  assert.equal(cap.json.data.intent.status, 'captured');

  const partRef = await site.ask('POST', '/api/v1/finance/payments', {
    as: admin,
    body: { mode: 'transition', paymentId: piId, action: 'refund', refundAmountMinor: 3000 }
  });
  assert.equal(partRef.status, 200, partRef.text);
  assert.equal(partRef.json.data.intent.status, 'partially_refunded');
  assert.equal(partRef.json.data.intent.refundedMinor, 3000);
});

test('Double-entry ledger enforces SUM(debits)===SUM(credits) and backs the closed-loop Customer Prepaid Wallet', async () => {
  // Unbalanced journal MUST be rejected
  const unbalanced = await site.ask('POST', '/api/v1/finance/ledger', {
    as: admin,
    body: {
      referenceId: 'BAD-JRN-1',
      referenceType: 'test',
      currency: 'SAR',
      lines: [
        { accountCode: 'ASSET:TEST', accountType: 'ASSET', debitMinor: 5000, creditMinor: 0 },
        { accountCode: 'REVENUE:TEST', accountType: 'REVENUE', debitMinor: 0, creditMinor: 4000 }
      ]
    }
  });
  assert.equal(unbalanced.status, 400, unbalanced.text);
  assert.equal(unbalanced.json.error.code, 'UNBALANCED_JOURNAL');

  // Fund Amal's closed-loop prepaid balance -> Deduct -> Refund Credit
  const funded = await site.ask('POST', '/api/v1/finance/wallet', {
    as: admin,
    body: { action: 'fund', userId: amal.id, amountMinor: 20000, currency: 'SAR', referenceId: 'TOPUP-101', gatewayCode: 'moyasar' }
  });
  assert.equal(funded.status, 201, funded.text);
  assert.equal(funded.json.data.wallet.balanceMinor, 20000);
  assert.equal(funded.json.data.wallet.isRegulatedBankDeposit, false);
  assert.equal(funded.json.data.wallet.classification, 'closed_loop_prepaid_telecom_balance');

  const deducted = await site.ask('POST', '/api/v1/finance/wallet', {
    as: admin,
    body: { action: 'deduct', userId: amal.id, amountMinor: 7500, currency: 'SAR', referenceId: 'ORD-202' }
  });
  assert.equal(deducted.status, 200, deducted.text);
  assert.equal(deducted.json.data.wallet.balanceMinor, 12500);

  // Overdraft refused
  const overdraft = await site.ask('POST', '/api/v1/finance/wallet', {
    as: admin,
    body: { action: 'deduct', userId: amal.id, amountMinor: 99999, currency: 'SAR', referenceId: 'ORD-BAD' }
  });
  assert.equal(overdraft.status, 400);

  // Customer reads their own wallet statement
  const stmt = await site.ask('GET', '/api/v1/finance/wallet?currency=SAR', { as: amal });
  assert.equal(stmt.status, 200, stmt.text);
  assert.equal(stmt.json.data.wallet.balanceMinor, 12500);
  assert.equal(stmt.json.data.wallet.statement.length, 2);
});

test('Usage billing prevents duplicate charges, invoicing issues sequential INV/CN with FX, reconciliation stays balanced, and AI Finance stays read-only', async () => {
  // Ingest authoritative usage event then bill it twice -> second run skips already-billed event!
  const subId = 'sub_fin_usage_01';
  const ing = await site.ask('POST', '/api/v1/telecom/usage', {
    as: admin,
    body: {
      source: 'mock',
      eventId: 'cdr_fin_001',
      subscriptionId: subId,
      dataMb: 2048,
      voiceSec: 60,
      smsCount: 2,
      isRoaming: true,
      countryCode: 'AE'
    }
  });
  assert.equal(ing.status, 201, ing.text);

  const bill1 = await site.ask('POST', '/api/v1/finance/usage-billing', {
    as: admin,
    body: { subscriptionId: subId, currency: 'SAR' }
  });
  assert.equal(bill1.status, 200, bill1.text);
  assert.equal(bill1.json.data.newlyBilledCount, 1);
  assert.ok(bill1.json.data.totalChargedMinor > 0);

  const bill2 = await site.ask('POST', '/api/v1/finance/usage-billing', {
    as: admin,
    body: { subscriptionId: subId, currency: 'SAR' }
  });
  assert.equal(bill2.status, 200);
  assert.equal(bill2.json.data.newlyBilledCount, 0);
  assert.equal(bill2.json.data.skippedAlreadyBilled, 1);

  // Multi-currency FX conversion (USD -> AED & GBP)
  const fx = await site.ask('GET', '/api/v1/finance/invoices?convert=10000&from=USD&to=GBP');
  assert.equal(fx.status, 200, fx.text);
  assert.equal(fx.json.data.conversion.convertedAmountMinor, 7900);
  assert.ok(fx.json.data.conversion.rateTimestamp);

  // Sequential Invoice + Credit Note
  const inv = await site.ask('POST', '/api/v1/finance/invoices', {
    as: admin,
    body: {
      documentType: 'reseller_invoice',
      counterpartyRef: 'org_ksa_01',
      counterpartyName: 'Riyadh Telecom Trading LLC',
      countryCode: 'SA',
      currency: 'SAR',
      subtotalMinor: 100000,
      vatRatePct: 15,
      referenceId: 'PO-KSA-77'
    }
  });
  assert.equal(inv.status, 201, inv.text);
  assert.match(inv.json.data.invoice.invoiceNumber, /^INV-\d{4}-000001$/);
  assert.equal(inv.json.data.invoice.vatMinor, 15000);
  assert.equal(inv.json.data.invoice.totalMinor, 115000);

  const cn = await site.ask('POST', '/api/v1/finance/invoices', {
    as: admin,
    body: {
      documentType: 'credit_note',
      counterpartyRef: 'org_ksa_01',
      counterpartyName: 'Riyadh Telecom Trading LLC',
      countryCode: 'SA',
      currency: 'SAR',
      subtotalMinor: 10000,
      vatRatePct: 15,
      referenceId: inv.json.data.invoice.invoiceNumber
    }
  });
  assert.equal(cn.status, 201, cn.text);
  assert.match(cn.json.data.invoice.invoiceNumber, /^CN-\d{4}-000002$/);

  // Automated Reconciliation confirms global double-entry trial balance is 100% balanced & auto-adjustment is disabled
  const recon = await site.ask('GET', '/api/v1/finance/reconciliation', { as: admin });
  assert.equal(recon.status, 200, recon.text);
  assert.equal(recon.json.data.autoAdjustmentDisabled, true);
  assert.equal(recon.json.data.trialBalance.allCurrenciesBalanced, true);

  // AI Financial Intelligence enforces RBAC and blocks all autonomous financial mutations
  assert.equal((await site.ask('POST', '/api/v1/finance/ai-intel', { as: amal, body: { topic: 'payment_failures' } })).status, 403);
  const ai = await site.ask('POST', '/api/v1/finance/ai-intel', { as: admin, body: { topic: 'payment_failures' } });
  assert.equal(ai.status, 200, ai.text);
  assert.equal(ai.json.data.readOnly, true);
  assert.equal(ai.json.data.transfersBlocked, true);
  assert.equal(ai.json.data.refundsBlocked, true);
  assert.equal(ai.json.data.balanceEditsBlocked, true);
  assert.equal(ai.json.data.creditApprovalBlocked, true);
  assert.equal(ai.json.data.settlementExecutionBlocked, true);
});
