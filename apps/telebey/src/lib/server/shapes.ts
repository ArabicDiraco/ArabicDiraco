import { json, type RequestEvent } from '@sveltejs/kit';
import { countRefused, takesBytes } from './firewall';

/**
 * What a request may have in it, for every address of the API that takes something. Only the fields that are listed here reach the
 * code behind it, and only when they are of the right kind and not too long. An address that isn't listed takes nothing.
 * New address? Then it needs a line here, or its body arrives empty.
 */

class Wrong extends Error {
  constructor(readonly field: string) {
    super(field);
  }
}
/** Gives back what is left of a value, or throws where it is wrong. */
type Check = (value: unknown, field: string) => unknown;

/** Words. A number is fine too, because a phone number is sometimes sent as one. */
const text = (max = 300): Check => (value, field) => {
  const s = typeof value === 'number' && Number.isFinite(value) ? String(value) : value;
  if (typeof s !== 'string' || s.length > max || s.includes('\0')) throw new Wrong(field);
  return s;
};
const number = (min: number, max: number): Check => (value, field) => {
  const n = typeof value === 'string' && /^-?\d{1,15}(\.\d{1,6})?$/.test(value.trim()) ? Number(value) : value;
  if (typeof n !== 'number' || !(n >= min && n <= max)) throw new Wrong(field);
  return n;
};
const yesNo: Check = (value, field) => {
  if (typeof value !== 'boolean') throw new Wrong(field);
  return value;
};
const oneOf = (...words: string[]): Check => (value, field) => {
  if (typeof value !== 'string' || !words.includes(value)) throw new Wrong(field);
  return value;
};
const list = (of: Check, most: number): Check => (value, field) => {
  if (!Array.isArray(value) || value.length > most) throw new Wrong(field);
  return value.map((v, i) => of(v, `${field}.${i}`));
};
const orNull = (of: Check): Check => (value, field) => (value === null ? null : of(value, field));
/** What a passkey answers. The passkey library checks what is in it. */
const answer: Check = (value, field) => {
  if (!value || typeof value !== 'object' || JSON.stringify(value).length > 20_000) throw new Wrong(field);
  return value;
};
const shape = (fields: Record<string, Check>): Check => (value, field) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Wrong(field);
  const from = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [name, check] of Object.entries(fields)) {
    if (!Object.hasOwn(from, name)) continue;
    const got = from[name] === null ? (check as { null?: true }).null ? null : undefined : check(from[name], field ? `${field}.${name}` : name);
    if (got !== undefined) out[name] = got;
  }
  return out;
};
/** Fields whose names we don't know beforehand, such as one for each supplier. */
const named = (of: Check, most: number): Check => (value, field) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Wrong(field);
  const rows = Object.entries(value);
  if (rows.length > most || rows.some(([name]) => !/^[a-z][\w-]{0,59}$/i.test(name))) throw new Wrong(field);
  return Object.fromEntries(rows.map(([name, v]) => [name, of(v, `${field}.${name}`)]));
};
/** Here empty means something: "no end" or "no limit". */
const mayBeEmpty = (of: Check): Check => Object.assign(orNull(of), { null: true as const });

const id = text(120);
const address = text(254);
const cents = number(0, 100_000_000);
const plan = {
  id, code: text(80), name: text(120), description: text(2000), dataLabel: text(40), dataLimitMb: number(-1, 100_000_000), priceCents: cents, validityDays: number(0, 3660),
  features: list(text(300), 40), popular: yesNo, isActive: yesNo, sortOrder: number(-10_000, 10_000), kind: oneOf('plan', 'topup', 'homenet'), coverage: oneOf('local', 'regional', 'global'),
  countries: list(text(60), 300), supplierCode: text(200), supplierCodes: named(text(200), 10), supplierCosts: named(orNull(cents), 10), profileId: id
};
const product = {
  name: text(200), handle: text(200), description: text(5000), priceCents: cents, category: text(80), stock: number(0, 1_000_000), image: text(500), isActive: yesNo
};
const line = {
  imsi: text(20), msisdn: text(30), subscriberStatus: number(0, 1), operatorDeterminedBarring: number(0, 8), networkAccessMode: number(0, 2), k: text(80), opc: text(80), amf: text(8),
  ambrDlValue: number(1, 1_000_000), ambrDlUnit: number(0, 4), ambrUlValue: number(1, 1_000_000), ambrUlUnit: number(0, 4), sliceSst: number(0, 255), sliceSd: text(6), apn: text(100),
  sessionType: number(1, 3), qosIndex: number(1, 255), arpPriority: number(1, 15), profileName: text(120)
};
const folder = { name: text(500), parentHash: text(64) };
const country = text(2);
const shipping = shape({ name: text(200), phone: text(60), address: text(500), city: text(200), postcode: text(40), country: text(100) });
const firm = { name: text(300), country, registration: text(100), tax: text(100), address: text(500), city: text(200) };

const BODIES: Record<string, Record<string, Record<string, Check>>> = {
  '/api/telebey/admin/door': {
    POST: { action: text(30), ticket: text(200), answer, code: text(60), setup: text(80), name: text(200), id: text(2000) }
  },
  '/api/telebey/admin/people': { POST: { action: text(20), admin: text(200), pass: text(100) } },
  '/api/telebey/admin/report': { POST: { what: text(40), account: text(300) } },
  '/api/telebey/cloud/action': {
    POST: {
      action: text(40), itemType: oneOf('file', 'folder'), hash: text(64), name: text(500), targetFolderHash: text(64), enabled: yesNo, password: text(200), email: address, emails: text(5000),
      message: text(2000), permission: oneOf('view', 'edit'), expiresAt: mayBeEmpty(text(40)), maxDownloads: mayBeEmpty(number(0, 1_000_000)), link: text(64)
    }
  },
  '/api/telebey/cloud/admin': {
    PUT: {
      quotaBytes: number(0, 1e15), maxFileBytes: number(0, 1e13), allowedExtensions: list(text(20), 300), blockedExtensions: list(text(20), 300),
      doors: shape({ links: yesNo, requests: yesNo, phone: yesNo, mail: yesNo, api: yesNo })
    },
    POST: { action: text(40), itemType: oneOf('file', 'folder'), hash: text(64), userId: text(200), userEmail: address, reason: text(500), keyId: id, blocked: yesNo }
  },
  '/api/telebey/cloud/comments/[hash]': { POST: { body: text(5000) } },
  '/api/telebey/cloud/folders': { POST: folder },
  '/api/telebey/cloud/v1/folders': { POST: folder },
  '/api/telebey/cloud/models': {
    POST: {
      name: text(160),
      slug: text(120),
      publisher: text(120),
      summary: text(2000),
      task: oneOf('text-generation', 'data-analysis', 'classification', 'regression', 'vision', 'anomaly-detection', 'forecasting', 'other'),
      framework: oneOf('ollama', 'pytorch', 'tensorflow', 'sklearn', 'xgboost', 'onnx', 'other'),
      baseModel: text(120),
      version: text(40),
      stage: oneOf('development', 'staging', 'production', 'archived'),
      license: text(80),
      sizeBytes: number(0, 1e14),
      tags: list(text(60), 20),
      metrics: list(shape({ name: text(80), value: text(80) }), 20),
      installCommand: text(2000),
      downloadUrl: text(500),
      modelCard: text(20_000),
      cloudFileHash: text(64)
    }
  },
  '/api/telebey/cloud/models/[slug]': {
    POST: { action: oneOf('download', 'save-to-cloud'), folderHash: text(64) }
  },
  '/api/telebey/cloud/datasets': {
    POST: {
      name: text(160),
      slug: text(120),
      publisher: text(120),
      summary: text(2000),
      source: oneOf('cameras', 'sensors', 'logs', 'business', 'other'),
      format: oneOf('csv', 'parquet', 'jsonl', 'json', 'images', 'other'),
      version: text(40),
      license: text(80),
      rowCount: number(0, 1e12),
      columnCount: number(0, 10_000),
      sizeBytes: number(0, 1e14),
      tags: list(text(60), 20),
      schemaColumns: list(shape({ column: text(120), type: text(60), description: text(300) }), 100),
      sampleData: text(50_000),
      downloadUrl: text(500),
      datasetCard: text(20_000),
      cloudFileHash: text(64)
    }
  },
  '/api/telebey/cloud/datasets/[slug]': {
    POST: { action: oneOf('download', 'save-to-cloud'), folderHash: text(64) }
  },
  '/api/telebey/cloud/requests': {
    POST: { title: text(500), description: text(2000), shownName: text(300), folderHash: text(64), password: text(200), deadline: text(40) },
    PATCH: { hash: text(64), active: yesNo }
  },
  '/api/telebey/cloud/requests/[hash]': { PUT: { password: text(200) } },
  '/api/telebey/cloud/share/[hash]/unlock': { POST: { password: text(200) } },
  '/api/telebey/cloud/uploads/init': {
    POST: {
      fileName: text(1000), totalBytes: number(0, 1e13), mime: text(200), folderHash: text(64), actorName: text(300), lastModified: number(-1e14, 1e14), wirelessToken: text(64), requestHash: text(64)
    }
  },
  '/api/telebey/cloud/versions/[hash]': { POST: { versionId: id } },
  '/api/telebey/cloud/wireless': { POST: { folderHash: text(64), label: text(300), expiresMinutes: number(0, 100_000) } },
  '/api/telebey/cloud/zip': { POST: { fileHashes: list(text(64), 500), folderHashes: list(text(64), 500), link: text(64) } },
  '/api/telebey/community': {
    POST: {
      title: text(160),
      content: text(5000),
      topic: text(60),
      roomSlug: text(40),
      kind: oneOf('discussion', 'question', 'poll'),
      pollQuestion: text(200),
      pollOptions: list(text(100), 6)
    }
  },
  '/api/telebey/community/[id]/replies': { POST: { content: text(5000) } },
  '/api/telebey/community/[id]/vote': { POST: { optionIndex: number(0, 10) } },
  '/api/telebey/community/[id]/solve': { POST: { replyId: text(80) } },
  '/api/telebey/community/[id]/report': { POST: { replyId: text(80), reason: text(500) } },
  '/api/telebey/community/private': {
    POST: {
      recipientId: text(120),
      recipientName: text(120),
      content: text(4000)
    }
  },
  '/api/telebey/company': { PUT: { name: text(300), address: text(500), registration: text(300), tax: text(300), email: address, phone: text(60) } },
  '/api/telebey/companies': { POST: firm },
  '/api/telebey/companies/[id]': { PATCH: firm },
  '/api/telebey/companies/[id]/people': { POST: { action: oneOf('add', 'change', 'remove'), email: address, name: text(200), role: oneOf('owner', 'manager', 'member'), lines: oneOf('block', 'keep') } },
  '/api/telebey/companies/[id]/lines': {
    POST: {
      action: oneOf('order', 'renew', 'hand', 'block'), rows: list(shape({ email: address, name: text(200), planId: id }), 100), simType: oneOf('esim', 'physical'), shipping, cart: id, totalCents: cents,
      simIds: list(id, 100), planId: id, simId: id, email: address, name: text(200)
    }
  },
  '/api/telebey/companies/admin': {
    POST: { action: text(20), id, maxByHand: mayBeEmpty(number(0, 10_000)), note: text(2000), email: address, businessLines: number(0, 10_000), businessLinesFree: number(0, 10_000) }
  },
  '/api/telebey/content': { PUT: { kind: text(40), key: text(2000), value: text(20_000) } },
  '/api/telebey/backups': { POST: { action: oneOf('run', 'key'), key: text(100) } },
  '/api/telebey/countries': { POST: { name: text(100), flag: text(20), rowGroup: number(1, 3) } },
  '/api/telebey/email': { POST: { action: text(20), code: text(20) } },
  '/api/telebey/security': { POST: { action: oneOf('test', 'check-log') } },
  '/api/telebey/security/incidents/[id]': {
    POST: { action: oneOf('look', 'note', 'close', 'open', 'shut-out', 'end-member', 'end-admin'), text: text(2000), outcome: oneOf('over', 'false'), value: text(200), hours: number(0, 100_000) }
  },
  '/api/telebey/firewall': { POST: { action: oneOf('open', 'shut'), address: text(60), hours: number(0, 100_000), why: text(300) } },
  '/api/telebey/geo': {
    PUT: {
      enabled: yesNo, primaryCountry: country, primaryCity: text(80), allowedRegisterCountries: list(country, 260), blockedRegions: list(text(20), 20), blockedRegionExceptions: list(country, 260),
      blockedCountries: list(country, 260), registerPathPrefixes: list(text(200), 100), updatedAt: text(40),
      redirects: list(shape({ id, match: text(20), except: list(country, 260), targetUrl: text(500), statusCode: number(302, 307) }), 100)
    }
  },
  '/api/telebey/homenet': {
    POST: { country, city: text(200), areaId: id, area: text(200), kind: oneOf('apartment', 'villa', 'office'), building: text(300), unit: text(100), businessId: id }
  },
  '/api/telebey/homenet/order': { POST: { homeId: id, planId: id, routerId: id, name: text(200), phone: text(60), postcode: text(40), totalCents: cents } },
  '/api/telebey/homenet/homes/[id]': { POST: { action: oneOf('leave', 'move'), from: id } },
  '/api/telebey/homenet/admin': {
    POST: {
      action: text(20), id, country, city: text(200), name: text(200), status: oneOf('open', 'soon', 'closed'), homesMax: mayBeEmpty(number(0, 1_000_000)), area: text(200), areaId: id,
      homesPerAccount: number(0, 10_000), holdDays: number(0, 10_000)
    }
  },
  '/api/telebey/messages': { POST: { kind: oneOf('support', 'homenet'), name: text(200), email: address, subject: text(300), message: text(10_000), idempotencyKey: text(120) } },
  '/api/telebey/messages/[id]': { PATCH: { status: text(20) } },
  '/api/telebey/livechat/messages': {
    POST: { conversationId: id, visitorToken: text(120), name: text(120), email: address, pageUrl: text(300), message: text(2000), clientMsgId: text(100) }
  },
  '/api/telebey/livechat/conversations/[id]/close': { POST: { visitorToken: text(120) } },
  '/api/telebey/notices': { POST: { title: text(300), text: text(5000), to: address } },
  '/api/telebey/orders': {
    POST: {
      cart: id, simType: text(20), totalCents: cents, currency: text(3), userEmail: address, userName: text(200),
      items: list(
        shape({
          id, productName: text(200), variantName: text(200), unitPrice: cents, quantity: number(0, 1000), image: text(500), simType: text(20), renewSimId: id, topUp: yesNo
        }), 60
      ),
      shipping
    }
  },
  '/api/telebey/orders/[id]': { PATCH: { status: text(20), tracking: text(300), checked: yesNo } },
  '/api/telebey/orders/[id]/refund': { POST: { cents } },
  '/api/telebey/plans': { POST: plan },
  '/api/telebey/plans/[id]': { PATCH: plan },
  '/api/telebey/plans/buy': { POST: { planId: id, simId: id } },
  '/api/telebey/products': { POST: product },
  '/api/telebey/products/[id]': { PATCH: product },
  '/api/telebey/catalog/products': {
    POST: {
      brandName: text(120),
      manufacturer: text(120),
      name: text(240),
      model: text(140),
      productFamily: text(140),
      categorySlug: text(80),
      mpn: text(120),
      gtins: list(text(32), 10),
      shortDescription: text(2000),
      fullDescription: text(12_000),
      color: text(80),
      storage: text(60),
      ram: text(60),
      costPriceCents: cents,
      retailPriceCents: cents,
      salePriceCents: mayBeEmpty(cents),
      stockQuantity: number(0, 1_000_000),
      warrantyMonths: mayBeEmpty(number(0, 120)),
      imageUrl: text(1000),
      licenseStatus: oneOf('open_icecat', 'official_manufacturer', 'licensed_supplier', 'unverified')
    }
  },
  '/api/telebey/catalog/products/[id]': {
    PATCH: {
      action: oneOf('update', 'approve', 'publish', 'archive'),
      publishToShop: yesNo,
      name: text(240),
      model: text(140),
      productFamily: text(140),
      categorySlug: text(80),
      mpn: text(120),
      gtin13: text(32),
      shortDescription: text(2000),
      fullDescription: text(12_000),
      status: oneOf('draft', 'pending_review', 'approved', 'published', 'archived'),
      costPriceCents: cents,
      retailPriceCents: cents,
      salePriceCents: mayBeEmpty(cents),
      stockQuantity: number(0, 1_000_000),
      warrantyMonths: mayBeEmpty(number(0, 120))
    }
  },
  '/api/telebey/catalog/sources': {
    POST: {
      action: oneOf('save', 'test'),
      sourceId: text(60),
      enabled: yesNo,
      baseUrl: text(400),
      credentials: named(text(1000), 12)
    }
  },
  '/api/telebey/catalog/imports': {
    POST: {
      action: oneOf('run', 'pause', 'resume'),
      jobId: id,
      sourceId: oneOf('open_icecat', 'techspecs', 'suppliers', 'manufacturers'),
      mode: oneOf('seed_batch', 'lookup', 'feed'),
      brandFilter: text(80),
      categoryFilter: text(80),
      query: text(200),
      targets: list(
        shape({
          gtin: text(32),
          brand: text(100),
          productCode: text(120),
          categoryHint: text(80)
        }),
        40
      ),
      feedFormat: oneOf('json', 'csv', 'xml'),
      feedContent: text(500_000),
      downloadImages: yesNo,
      maxImagesPerProduct: number(0, 12)
    }
  },
  '/api/telebey/catalog/qc': {
    POST: {
      action: oneOf('approve', 'bulk_approve'),
      productIds: list(id, 100),
      publishToShop: yesNo
    }
  },
  '/api/telebey/catalog/markets': {
    PUT: {
      kind: oneOf('market', 'translation'),
      productId: id,
      countryCode: text(3),
      currency: text(4),
      retailPriceMinor: cents,
      salePriceMinor: mayBeEmpty(cents),
      vatPct: number(0, 50),
      stockQuantity: number(0, 1_000_000),
      isAvailable: yesNo,
      approvedForSale: yesNo,
      shippingNotes: text(500),
      restrictions: text(500),
      warrantyTerms: text(500),
      language: oneOf('en', 'ar', 'nl', 'fr', 'de', 'es'),
      title: text(240),
      shortDescription: text(2000),
      fullDescription: text(12_000),
      seoTitle: text(200),
      seoDescription: text(400)
    }
  },
  '/api/telebey/catalog/sync': {
    POST: {
      action: oneOf('trigger', 'update'),
      scheduleId: id,
      enabled: yesNo,
      intervalMinutes: number(5, 43200)
    }
  },
  '/api/telebey/catalog/workbook': {
    POST: {
      filename: text(260),
      base64: text(15_000_000),
      downloadImages: yesNo
    }
  },
  '/api/telebey/catalog/enrich': {
    POST: {
      action: oneOf('enrich_one', 'enrich_all'),
      productId: id,
      maxImages: number(1, 12),
      limit: number(1, 200)
    }
  },
  '/api/telebey/profile': { PATCH: { phone: text(60), preferredApn: text(100), billingAlerts: yesNo, language: text(8) } },
  '/api/telebey/profiles': {
    POST: {
      title: text(120), apn: text(100), sliceSst: line.sliceSst, sliceSd: line.sliceSd, qosIndex: line.qosIndex, arpPriority: line.arpPriority, ambrDlValue: line.ambrDlValue,
      ambrDlUnit: line.ambrDlUnit, ambrUlValue: line.ambrUlValue, ambrUlUnit: line.ambrUlUnit, subscriberStatus: line.subscriberStatus
    }
  },
  '/api/telebey/sims': { POST: { csv: text(2_000_000), simType: oneOf('esim', 'physical') } },
  '/api/telebey/sims/[id]': { PATCH: { action: text(20), userEmail: address, userName: text(200), planId: id, msisdn: text(60), apn: text(200), dataUsedMb: number(0, 1e9) } },
  '/api/telebey/sims/ask': { POST: { simId: id } },
  '/api/telebey/sims/activate': { POST: { simId: id, iccid: text(40) } },
  '/api/telebey/sims/block': { POST: { simId: id } },
  '/api/telebey/sims/remove': { POST: { simId: id } },
  '/api/telebey/sims/rename': { POST: { simId: id, name: text(200) } },
  '/api/telebey/stores': {
    POST: { name: text(200), address: text(500), phone: text(60), hours: text(200), city: text(100), pinX: text(12), pinY: text(12), isActive: yesNo }
  },
  '/api/telebey/subscribers': { POST: line },
  '/api/telebey/subscribers/[imsi]': { PATCH: line },
  '/api/telebey/slack': { POST: { action: text(30), approvalId: id, channel: text(80), title: text(200), detail: text(2000) } },
  '/api/telebey/supplier': { POST: { action: text(20), id, choice: oneOf('cheapest', 'order') } },
  '/api/telebey/supplier/[id]': {
    PUT: { keys: named(text(2000), 10), live: yesNo, on: yesNo, first: yesNo, lowCents: cents, unit: oneOf('', 'B', 'KB', 'MB', 'GB'), countsLeft: yesNo },
    DELETE: {}
  },
  '/api/telebey/waitlist': { POST: { country: text(3) } },
  '/api/telebey/wishlist': { POST: { productId: id, productName: text(200), variantName: text(200), unitPrice: cents, image: text(500) } },
  '/api/v1/auth': { DELETE: { all: yesNo, sessionId: id } },
  '/api/v1/users': { PATCH: { phone: text(60), preferredApn: text(100), billingAlerts: yesNo, language: text(8) } },
  '/api/v1/esim': { POST: { simId: id, iccid: text(40) } },
  '/api/v1/sim': { POST: { action: oneOf('activate', 'block', 'rename'), simId: id, iccid: text(40), nickname: text(80) } },
  '/api/v1/notifications': { PATCH: {} },
  '/api/v1/devices': {
    POST: {
      deviceId: id,
      platform: oneOf('ios', 'android'),
      pushProvider: oneOf('apns', 'fcm', 'none'),
      pushToken: text(512),
      deviceName: text(120),
      osVersion: text(40),
      appVersion: text(40)
    },
    DELETE: { deviceId: id }
  },
  '/api/v1/orders': {
    POST: {
      items: list(shape({ id, quantity: number(1, 50) }), 25),
      simType: oneOf('esim', 'physical'),
      shipping: orNull(shipping),
      totalCents: cents
    }
  },
  '/api/v1/ops/incidents': {
    POST: {
      action: oneOf('create', 'update'),
      incidentId: id,
      affectedComponent: text(120),
      severity: oneOf('P0', 'P1', 'P2', 'P3'),
      title: text(200),
      errorDescription: text(2000),
      rootCauseAnalysis: text(2000),
      impactAssessment: text(1000),
      recommendedAction: text(1000),
      recoveryStatus: oneOf('open', 'investigating', 'mitigated', 'awaiting_approval', 'resolved'),
      note: text(500)
    }
  },
  '/api/v1/ops/heal': {
    POST: {
      mode: oneOf('heal', 'simulate'),
      action: text(60),
      target: text(120),
      reason: text(500),
      scenario: oneOf('api_latency_spike', 'provider_outage', 'database_saturation', 'disk_pressure', 'webhook_failure_burst')
    }
  },
  '/api/v1/ops/ai-analyze': {
    POST: {
      errorLogs: list(text(2000), 50),
      http5xxCount: number(0, 10_000_000),
      httpRequestsTotal: number(0, 100_000_000),
      httpAvgLatencyMs: number(0, 600_000),
      authFailures: number(0, 10_000_000),
      providerErrors: number(0, 10_000_000),
      webhookFailures: number(0, 10_000_000),
      paymentFailures: number(0, 10_000_000),
      deadLetterJobs: number(0, 1_000_000),
      diskUsedPct: number(0, 100),
      memoryUsedPct: number(0, 100),
      cpuLoadPct: number(0, 100),
      openCircuits: list(text(80), 30)
    }
  },
  '/api/v1/ops/providers': {
    POST: {
      fromProvider: text(40),
      toProvider: text(40),
      hasActiveCustomerTransaction: yesNo,
      capabilitiesCompatible: yesNo,
      transactionState: oneOf('idle', 'pending_payment', 'provisioning_in_flight', 'completed')
    }
  },
  '/api/v1/ops/ai-assistant': {
    POST: {
      queryType: oneOf(
        'system_health',
        'failed_subscriptions',
        'provisioning_issues',
        'provider_performance',
        'api_traffic',
        'billing_discrepancies',
        'executive_report'
      ),
      question: text(500)
    }
  },
  '/api/v1/markets': {
    POST: {
      countryCode: text(8),
      name: text(120),
      region: oneOf('GCC', 'Europe', 'Global'),
      currency: oneOf('SAR', 'AED', 'EUR', 'USD'),
      fxRateFromUsd: number(0.0001, 10000),
      vatRatePct: number(0, 50),
      languages: list(text(12), 10),
      defaultLanguage: text(12),
      enabled: yesNo,
      launchStage: oneOf('primary_launch', 'expansion_ready', 'beta', 'planned'),
      preferredProviders: list(text(40), 10)
    }
  },
  '/api/v1/pricing': {
    POST: {
      planId: id,
      market: text(8),
      tier: oneOf('retail', 'business', 'reseller_bronze', 'reseller_silver', 'reseller_gold'),
      quantity: number(1, 500),
      promoCode: text(40)
    }
  },
  '/api/v1/providers/orchestrate': {
    POST: {
      countryCode: text(8),
      category: oneOf(
        'esim',
        'physical_sim',
        'mobile_data',
        'voice',
        'sms',
        'international_roaming',
        'local_number',
        'international_number',
        'business_connectivity',
        'travel_connectivity'
      ),
      activeTransactionId: id,
      currentTransactionProvider: text(40),
      commercialPriority: oneOf('balanced', 'lowest_cost', 'highest_reliability')
    }
  },
  '/api/v1/subscriptions': {
    POST: {
      subscriptionId: id,
      action: oneOf('activate', 'renew', 'suspend', 'reactivate', 'cancel', 'change_plan'),
      model: oneOf('prepaid', 'postpaid', 'recurring', 'one_time_data', 'business', 'travel'),
      autoRenew: yesNo,
      newPlanId: id,
      note: text(500)
    }
  },
  '/api/v1/admin/partners': {
    POST: {
      name: text(160),
      contactEmail: address,
      tier: oneOf('reseller_bronze', 'reseller_silver', 'reseller_gold'),
      scopes: list(text(40), 16),
      monthlyQuota: number(100, 10_000_000),
      whiteLabelBrand: text(120),
      sandbox: yesNo
    }
  },
  '/api/v1/partner/orders': {
    POST: {
      planId: id,
      market: text(8),
      quantity: number(1, 100),
      externalRef: text(120)
    }
  },
  '/api/v1/partner/subscriptions': {
    POST: {
      subscriptionId: id,
      action: oneOf('activate', 'renew', 'suspend', 'reactivate', 'cancel'),
      note: text(500)
    }
  },
  '/api/v1/partner/webhooks': {
    POST: {
      webhookUrl: text(500)
    }
  },
  '/api/v1/b2b/orgs': {
    POST: {
      action: oneOf('register', 'verify', 'add_member'),
      orgId: id,
      name: text(160),
      contactEmail: address,
      registrationNumber: text(80),
      vatId: text(80),
      countryCode: text(8),
      level: oneOf('master_distributor', 'regional_distributor', 'reseller', 'business_customer'),
      parentOrgId: id,
      partnerId: id,
      commissionRatePct: number(0, 30),
      customMarkupPct: number(0, 100),
      currency: oneOf('SAR', 'AED', 'EUR', 'USD'),
      creditLimitMinor: number(0, 1_000_000_000),
      verificationStatus: oneOf('pending', 'verified', 'rejected', 'suspended'),
      memberEmail: address,
      memberName: text(120),
      memberRole: oneOf('org_owner', 'org_admin', 'developer', 'finance', 'viewer')
    }
  },
  '/api/v1/b2b/resellers': {
    POST: {
      action: oneOf('ledger', 'commission_preview', 'rate_event'),
      orgId: id,
      kind: oneOf('credit_topup', 'order_debit', 'commission_earned', 'refund_credit'),
      amountMinor: number(1, 1_000_000_000),
      referenceId: text(120),
      note: text(400),
      orderTotalMinor: number(1, 1_000_000_000),
      planId: id,
      market: text(8)
    }
  },
  '/api/v1/whitelabel': {
    POST: {
      orgId: id,
      customDomain: text(200),
      brandName: text(120),
      logoUrl: text(500),
      primaryColor: text(12),
      accentColor: text(12),
      allowedMarkets: list(text(8), 20),
      allowedPlanIds: list(id, 100),
      retailMarkupPct: number(0, 200),
      paymentMode: oneOf('telebey_checkout', 'partner_stripe_connect', 'partner_invoiced'),
      supportEmail: address,
      supportUrl: text(500),
      enabled: yesNo
    }
  },
  '/api/v1/tmf/productOrderingManagement/v4/productOrder': {
    POST: {
      externalId: text(120),
      market: text(8),
      productOrderItem: list(
        shape({
          quantity: number(1, 100),
          productOffering: shape({ id })
        }),
        20
      )
    }
  },
  '/api/v1/b2b/ai-ops': {
    POST: {
      task: oneOf(
        'partner_onboarding_guide',
        'product_recommendations',
        'wholesale_margin_analysis',
        'sales_and_reseller_report',
        'api_integration_troubleshoot'
      ),
      marketCode: text(8)
    }
  },
  '/api/v1/telecom/mvno': {
    POST: {
      id: text(64),
      countryCode: text(8),
      operatorName: text(120),
      mccMnc: text(16),
      wholesaleProvider: text(40),
      integrationModel: oneOf('wholesale_esim_provider', 'mvne_aggregator', 'direct_mno_pending'),
      supportedTechnologies: list(oneOf('2G', '3G', '4G_LTE', '5G_NSA', '5G_SA'), 5),
      supportsEsimRsp: yesNo,
      supportsPhysicalSim: yesNo,
      supportsVoice: yesNo,
      supportsSms: yesNo,
      smdpCertifiedPartner: yesNo,
      status: oneOf('operational', 'degraded', 'maintenance', 'planned')
    }
  },
  '/api/v1/telecom/lifecycle': {
    POST: {
      mode: oneOf('provision', 'transition'),
      simKind: oneOf('physical', 'esim'),
      iccid: text(32),
      eid: text(40),
      providerId: text(40),
      countryCode: text(8),
      subscriberRef: text(120),
      action: oneOf('release', 'download', 'install', 'activate', 'suspend', 'reactivate', 'replace', 'delete', 'terminate'),
      replacementIccid: text(32),
      note: text(300)
    }
  },
  '/api/v1/telecom/usage': {
    POST: {
      source: text(60),
      eventId: text(128),
      subscriptionId: text(120),
      iccid: text(32),
      sessionId: text(100),
      dataMb: number(0, 10_000_000),
      voiceSec: number(0, 10_000_000),
      smsCount: number(0, 1_000_000),
      isRoaming: yesNo,
      countryCode: text(8),
      networkName: text(100),
      allowanceMb: number(1, 100_000_000),
      measuredAt: text(40)
    }
  },
  '/api/v1/telecom/roaming': {
    POST: {
      subscriptionId: text(120),
      roamingEnabled: yesNo,
      blockedCountries: list(text(8), 100),
      dailyCapMb: number(0, 102400)
    }
  },
  '/api/v1/telecom/ai-intel': {
    POST: {
      focus: oneOf('network_health', 'provisioning_failures', 'abnormal_usage', 'provider_outage_prediction', 'sim_activation_diagnostics')
    }
  },
  '/api/v1/tmf/serviceOrdering/v4/serviceOrder': {
    POST: {
      action: oneOf('add', 'activate', 'suspend', 'delete'),
      simKind: oneOf('physical', 'esim'),
      iccid: text(32),
      eid: text(40),
      providerId: text(40),
      countryCode: text(8)
    }
  },
  '/api/v1/finance/payments': {
    POST: {
      mode: oneOf('initiate', 'transition'),
      idempotencyKey: text(128),
      customerRef: text(120),
      countryCode: text(8),
      currency: text(6),
      amountMinor: number(1, 1_000_000_000),
      paymentMethod: text(40),
      preferredGateway: text(40),
      paymentId: id,
      action: oneOf('authorize', 'capture', 'fail', 'cancel', 'refund'),
      refundAmountMinor: number(1, 1_000_000_000),
      cardNumber: text(40),
      pan: text(40),
      cvv: text(10)
    }
  },
  '/api/v1/finance/wallet': {
    POST: {
      action: oneOf('fund', 'deduct', 'refund_credit'),
      userId: text(120),
      amountMinor: number(1, 1_000_000_000),
      currency: text(6),
      referenceId: text(120),
      gatewayCode: text(40),
      description: text(300)
    }
  },
  '/api/v1/finance/ledger': {
    POST: {
      referenceId: text(120),
      referenceType: text(60),
      currency: text(6),
      description: text(500),
      lines: list(
        shape({
          accountCode: text(120),
          accountType: oneOf('ASSET', 'LIABILITY', 'REVENUE', 'EXPENSE'),
          debitMinor: number(0, 1_000_000_000),
          creditMinor: number(0, 1_000_000_000)
        }),
        20
      )
    }
  },
  '/api/v1/finance/usage-billing': {
    POST: {
      subscriptionId: text(120),
      currency: text(6)
    }
  },
  '/api/v1/finance/invoices': {
    POST: {
      documentType: oneOf('customer_invoice', 'business_invoice', 'reseller_invoice', 'credit_note'),
      counterpartyRef: text(120),
      counterpartyName: text(160),
      countryCode: text(8),
      currency: text(6),
      subtotalMinor: number(1, 1_000_000_000),
      vatRatePct: number(0, 50),
      referenceId: text(120)
    }
  },
  '/api/v1/finance/ai-intel': {
    POST: {
      topic: oneOf('payment_failures', 'financial_anomalies', 'revenue_and_margins', 'reseller_performance', 'gateway_coverage')
    }
  },
  '/api/v1/superadmin/ai-command': {
    POST: {
      command: text(600),
      agentId: oneOf(
        'system_architect',
        'devops_assistant',
        'telecom_ops',
        'financial_analyst',
        'customer_support',
        'security_analyst',
        'business_intelligence',
        'api_engineer'
      )
    }
  },
  '/api/v1/superadmin/notifications': {
    POST: {
      action: oneOf('create', 'acknowledge'),
      notificationId: id,
      priority: oneOf('P0', 'P1', 'P2', 'P3'),
      category: oneOf(
        'incident',
        'provider_outage',
        'payment_failure',
        'provisioning_failure',
        'security_alert',
        'capacity_warning',
        'deployment',
        'ai_recommendation',
        'financial_discrepancy'
      ),
      title: text(200),
      message: text(1000),
      channels: list(oneOf('dashboard', 'email', 'push', 'slack'), 4)
    }
  },
  '/api/v1/superadmin/governance': {
    POST: {
      approvalId: id,
      decision: oneOf('approved', 'rejected'),
      note: text(400)
    }
  },
  '/api/v1/developers/apps': {
    POST: {
      action: oneOf('create', 'rotate_secret', 'revoke', 'approve_production'),
      appId: id,
      name: text(120),
      description: text(500),
      companyName: text(160),
      environment: oneOf('development', 'sandbox', 'production'),
      scopes: list(text(40), 20)
    }
  },
  '/api/v1/developers/oauth/token': {
    POST: {
      grant_type: text(40),
      client_id: text(80),
      client_secret: text(160),
      scope: text(500)
    }
  },
  '/api/v1/developers/sandbox': {
    POST: {
      action: oneOf('create_test_customer', 'provision_simulated_esim', 'activate_simulated_sim', 'mock_payment', 'simulate_webhook', 'simulate_error'),
      params: shape({
        email: address,
        market: text(8),
        iccid: text(32),
        outcome: text(30),
        gateway: text(40),
        currency: text(8),
        amountMinor: number(1, 100_000_000),
        eventType: text(60),
        statusCode: number(400, 599)
      })
    }
  },
  '/api/v1/developers/marketplace': {
    POST: {
      appId: id,
      apiProductId: id,
      commercialModel: oneOf('free_developer', 'pay_as_you_go', 'monthly_pro', 'usage_based', 'enterprise_agreement'),
      explicitAgreementAccepted: yesNo
    }
  },
  '/api/v1/developers/webhooks': {
    POST: {
      action: oneOf('register', 'rotate_secret', 'test_delivery', 'replay'),
      webhookId: id,
      url: text(500),
      events: list(text(60), 20),
      eventType: text(60)
    }
  },
  '/api/v1/developers/ai-assistant': {
    POST: {
      question: text(600),
      language: oneOf('typescript', 'javascript', 'python', 'php', 'csharp', 'java', 'swift', 'kotlin')
    }
  },
  '/api/v1/ai/agents': {
    POST: {
      agentId: oneOf(
        'ceo_assistant',
        'telecom_ops',
        'finance_agent',
        'customer_support',
        'sales_bd',
        'marketing_agent',
        'developer_agent',
        'devops_agent',
        'security_agent',
        'bi_agent'
      ),
      enabled: yesNo,
      modelTier: oneOf('fast', 'balanced', 'reasoning')
    }
  },
  '/api/v1/ai/orchestrate': {
    POST: {
      pipeline: oneOf('executive_weekly_report', 'support_esim_triage', 'security_incident_brief', 'custom'),
      agentSequence: list(
        oneOf(
          'ceo_assistant',
          'telecom_ops',
          'finance_agent',
          'customer_support',
          'sales_bd',
          'marketing_agent',
          'developer_agent',
          'devops_agent',
          'security_agent',
          'bi_agent'
        ),
        10
      ),
      prompt: text(800),
      contextRef: text(160)
    }
  },
  '/api/v1/ai/knowledge': {
    POST: {
      title: text(200),
      category: oneOf('product', 'api_docs', 'architecture', 'runbook', 'policy', 'support_kb', 'provider'),
      tenantScope: text(80),
      sourceRef: text(240),
      content: text(8000),
      retentionDays: number(7, 3650)
    }
  },
  '/api/v1/ai/workflows': {
    POST: {
      workflowType: oneOf(
        'customer_onboarding',
        'partner_onboarding',
        'provider_sync',
        'subscription_notification',
        'invoice_generation',
        'payment_reconciliation',
        'support_ticket_routing',
        'incident_notification',
        'operational_reporting'
      ),
      idempotencyKey: text(128),
      context: shape({
        referenceId: text(120),
        market: text(8),
        orgId: id,
        note: text(400)
      })
    }
  },
  '/api/v1/customer/ai-assistant': {
    POST: {
      message: text(800),
      marketCode: text(8),
      lang: oneOf('en', 'ar', 'nl', 'fr')
    }
  },
  '/api/v1/customer/notifications': {
    POST: {
      action: oneOf('preferences', 'dispatch'),
      channels: shape({
        push: yesNo,
        email: yesNo,
        inApp: yesNo
      }),
      categories: shape({
        subscription_activation: yesNo,
        esim_provisioning: yesNo,
        payment_confirmation: yesNo,
        renewal_reminders: yesNo,
        usage_alerts: yesNo,
        low_data_balance: yesNo,
        subscription_expiration: yesNo,
        provider_incidents: yesNo,
        security_alerts: yesNo
      }),
      category: oneOf(
        'subscription_activation',
        'esim_provisioning',
        'payment_confirmation',
        'renewal_reminders',
        'usage_alerts',
        'low_data_balance',
        'subscription_expiration',
        'provider_incidents',
        'security_alerts'
      ),
      dedupKey: text(120),
      title: text(160),
      message: text(600)
    }
  },
  '/api/v1/customer/loyalty': {
    POST: {
      referralCode: text(32)
    }
  },
  '/api/v1/enterprise/tenants': {
    POST: {
      action: oneOf('create', 'governance', 'issue_key'),
      tenantId: id,
      companyName: text(140),
      contactEmail: address,
      countryCode: text(8),
      currency: oneOf('SAR', 'AED', 'EUR', 'USD', 'GBP'),
      dataResidencyRegion: oneOf('gcc-sa', 'gcc-ae', 'eu-central', 'global'),
      assignedProviders: list(text(40), 10),
      platformSubscriptionFeeMinor: number(0, 100_000_000),
      transactionFeeBps: number(0, 2500),
      maxResellerDepth: number(1, 3),
      maxCustomers: number(1, 10_000_000),
      maxApiRpm: number(10, 100_000),
      status: oneOf('pending_approval', 'active', 'suspended'),
      keyName: text(100),
      environment: oneOf('sandbox', 'production'),
      scopes: list(text(40), 20)
    }
  },
  '/api/v1/enterprise/brands': {
    POST: {
      action: oneOf('upsert_brand', 'register_domain', 'verify_domain'),
      tenantId: id,
      brandName: text(120),
      logoUrl: text(500),
      faviconUrl: text(500),
      primaryColor: text(12),
      secondaryColor: text(12),
      typography: text(120),
      languages: list(text(8), 10),
      currencies: list(text(6), 10),
      supportEmail: address,
      termsUrl: text(500),
      privacyUrl: text(500),
      mobileAppName: text(60),
      bundleIdIos: text(100),
      packageNameAndroid: text(100),
      deepLinkScheme: text(40),
      hostname: text(200),
      role: oneOf('primary_web', 'customer_portal', 'esim_portal', 'support_portal'),
      domainId: id,
      presentedTxtToken: text(120)
    }
  },
  '/api/v1/enterprise/products': {
    POST: {
      tenantId: id,
      basePlanId: id,
      productType: oneOf('esim', 'physical_sim', 'mobile_data', 'voice', 'sms', 'roaming', 'monthly_subscription', 'prepaid'),
      brandProductName: text(140),
      brandDescription: text(600),
      retailPriceMinor: number(1, 1_000_000_000),
      resellerMarginPct: number(0, 40)
    }
  },
  '/api/v1/enterprise/resellers': {
    POST: {
      tenantId: id,
      companyName: text(140),
      contactEmail: address,
      countryCode: text(8),
      commissionPct: number(1, 35)
    }
  },
  '/api/v1/enterprise/customers': {
    POST: {
      action: oneOf('register_customer', 'record_sale'),
      tenantId: id,
      email: address,
      fullName: text(120),
      countryCode: text(8),
      resellerOrgId: id,
      tenantCustomerId: id,
      tenantProductId: id
    }
  },
  '/api/v1/enterprise/ai': {
    POST: {
      tenantId: id,
      agentId: oneOf(
        'enterprise_onboarding',
        'whitelabel_config',
        'telecom_product',
        'pricing_intelligence',
        'reseller_management',
        'partner_support',
        'billing_analysis',
        'security_monitoring',
        'partner_performance'
      ),
      prompt: text(800)
    }
  },
  '/api/v1/marketplace/suppliers': {
    POST: {
      action: oneOf('register', 'review', 'issue_key'),
      supplierId: id,
      status: oneOf('pending_verification', 'verified', 'rejected', 'suspended'),
      companyName: text(140),
      category: oneOf(
        'mno',
        'mvno',
        'esim_provider',
        'roaming_provider',
        'aggregator',
        'sms_provider',
        'voice_provider',
        'data_provider',
        'iot_provider',
        'satellite_provider',
        'enterprise_provider'
      ),
      contactEmail: address,
      licenseRef: text(120),
      businessDocRef: text(200),
      supportedCountries: list(text(6), 60),
      apiBaseUrl: text(500),
      webhookUrl: text(500),
      docsUrl: text(500),
      uptimePct: number(80, 100),
      activationSuccessPct: number(70, 100),
      avgLatencyMs: number(20, 5000),
      keyName: text(100)
    }
  },
  '/api/v1/marketplace/products': {
    POST: {
      action: oneOf('publish', 'update_price'),
      supplierId: id,
      productId: id,
      categoryGroup: oneOf('esim', 'mobile_connectivity', 'roaming', 'enterprise_iot', 'messaging'),
      subcategory: text(60),
      name: text(140),
      countryCoverage: list(text(6), 60),
      networkCoverage: list(text(60), 20),
      technologies: list(text(20), 10),
      dataAllowanceMb: number(0, 100_000_000),
      validityDays: number(1, 3650),
      speedLimitMbps: number(1, 10000),
      fairUsagePolicy: text(300),
      wholesalePriceMinor: number(1, 1_000_000_000),
      newWholesalePriceMinor: number(1, 1_000_000_000),
      currency: oneOf('SAR', 'AED', 'EUR', 'USD', 'GBP'),
      minOrderQty: number(1, 1_000_000),
      availableUnits: number(0, 100_000_000),
      activationMethod: oneOf('lpa_esim', 'physical_sim', 'api_instant', 'smpp_sms', 'sip_voice'),
      commercialModels: list(
        oneOf('wholesale', 'pay_as_you_go', 'prepaid', 'monthly_commitment', 'volume_tiered', 'enterprise_contract', 'custom_negotiated'),
        7
      ),
      contractRestrictions: text(300),
      reason: text(200)
    }
  },
  '/api/v1/marketplace/quotes': {
    POST: {
      productId: id,
      quantity: number(1, 10_000_000),
      targetCurrency: text(6),
      platformMarginPct: number(-100, 300),
      buyerResellerMarkupPct: number(-100, 300),
      commercialModel: oneOf('wholesale', 'pay_as_you_go', 'prepaid', 'monthly_commitment', 'volume_tiered', 'enterprise_contract', 'custom_negotiated'),
      allowNegativeMarginOverride: yesNo
    }
  },
  '/api/v1/marketplace/routing': {
    POST: {
      country: text(6),
      categoryGroup: oneOf('esim', 'mobile_connectivity', 'roaming', 'enterprise_iot', 'messaging'),
      quantity: number(1, 10_000_000),
      policy: oneOf('lowest_cost', 'best_quality', 'preferred_supplier', 'geographic_priority', 'failover', 'contract_priority'),
      preferredSupplierId: id
    }
  },
  '/api/v1/marketplace/orders': {
    POST: {
      action: oneOf('place_order', 'confirm_settlement'),
      orderId: id,
      buyerId: text(120),
      buyerType: text(40),
      productId: id,
      quantity: number(1, 10_000_000),
      targetCurrency: text(6),
      commercialModel: oneOf('wholesale', 'pay_as_you_go', 'prepaid', 'monthly_commitment', 'volume_tiered', 'enterprise_contract', 'custom_negotiated'),
      routingPolicy: oneOf('lowest_cost', 'best_quality', 'preferred_supplier', 'geographic_priority', 'failover', 'contract_priority'),
      idempotencyKey: text(128)
    }
  },
  '/api/v1/marketplace/ai': {
    POST: {
      agentId: oneOf(
        'supplier_discovery',
        'supplier_risk',
        'pricing_intelligence',
        'telecom_product_analysis',
        'network_quality',
        'procurement',
        'fraud_detection',
        'settlement_analysis',
        'marketplace_support'
      ),
      prompt: text(800),
      country: text(6)
    }
  },
  '/api/v1/netintel/telemetry': {
    POST: {
      dedupKey: text(160),
      providerId: text(60),
      country: text(6),
      networkId: text(80),
      metricType: oneOf(
        'availability_pct',
        'activation_success_pct',
        'provisioning_success_pct',
        'latency_ms',
        'packet_loss_pct',
        'throughput_mbps',
        'sms_delivery_pct',
        'voice_availability_pct',
        'roaming_reliability_pct',
        'api_response_ms'
      ),
      metricValue: number(0, 1_000_000),
      timestamp: text(40),
      dataSource: oneOf('directly_measured', 'provider_reported', 'estimated'),
      measurementMethod: oneOf('synthetic_probe', 'provider_api', 'provider_webhook', 'infra_metric', 'app_log'),
      confidence: oneOf('high', 'medium', 'low'),
      collectionStatus: oneOf('ok', 'partial', 'stale'),
      retentionDays: number(7, 730)
    }
  },
  '/api/v1/netintel/incidents': {
    POST: {
      action: oneOf('create', 'update'),
      incidentId: id,
      category: oneOf(
        'provider_outage',
        'roaming_failure',
        'esim_provisioning_failure',
        'sim_activation_failure',
        'data_degradation',
        'sms_delivery_failure',
        'voice_connectivity_issue',
        'api_outage',
        'security_incident',
        'billing_integration_issue'
      ),
      severity: oneOf('P0', 'P1', 'P2', 'P3'),
      title: text(200),
      affectedProviders: list(text(60), 10),
      affectedCountries: list(text(6), 30),
      affectedServices: list(text(40), 10),
      detectionSource: text(80),
      owner: text(80),
      customerImpact: text(400),
      status: oneOf('open', 'investigating', 'mitigated', 'resolved'),
      rootCause: text(500),
      resolution: text(500),
      note: text(300)
    }
  },
  '/api/v1/netintel/ai': {
    POST: {
      agentId: oneOf(
        'network_monitoring',
        'network_performance',
        'roaming_intelligence',
        'provider_reliability',
        'network_incident',
        'capacity_forecasting',
        'network_security',
        'routing_optimization',
        'network_reporting'
      ),
      prompt: text(800),
      country: text(6)
    }
  }
};

/** Checks what came with the request and puts what is left of it in its place. Gives back the refusal, or null when it may go on. */
export async function checkBody(event: RequestEvent): Promise<Response | null> {
  const id = event.route.id ?? '';
  const { method, body } = event.request;
  const fields = BODIES[id]?.[method];
  if (method === 'GET' || method === 'HEAD' || takesBytes(id) || !(body || fields)) return null;
  let words = '';
  try {
    if (body) words = await event.request.text();
  } catch {
    return countRefused(event, 'size');
  }
  let clean: unknown = {};
  try {
    if (words.trim()) clean = shape(fields ?? {})(JSON.parse(words), '');
  } catch (err) {
    const field = err instanceof Wrong ? err.field : '';
    countRefused(event, 'body');
    return json({ error: 'Something you filled in isn’t right. Check it and try again.', field: field || undefined }, { status: 400, headers: { 'cache-control': 'no-store' } });
  }
  const headers = new Headers(event.request.headers);
  headers.set('content-type', 'application/json');
  headers.delete('content-length');
  event.request = new Request(event.url, { method, headers, body: JSON.stringify(clean) });
  return null;
}
