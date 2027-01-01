import type { SimLifecycleRecord } from './simLifecycle';
import type { UsageEventRecord } from './usageEngine';

/**
 * TM Forum Open API Telecom Adapters (Apache-2.0 Specification Compatibility — Next Level 06 Section 13):
 * - TMF635 Usage Management v4
 * - TMF638 Service Inventory Management v4
 * - TMF640 Service Activation & Configuration v4
 * - TMF641 Service Ordering Management v4
 * - TMF677 Usage Consumption Management v4
 */

export function toTmf635Usage(ev: UsageEventRecord, baseUrl: string) {
  return {
    id: ev.id,
    href: `${baseUrl}/api/v1/tmf/usageManagement/v4/usage?subscriptionId=${encodeURIComponent(ev.subscriptionId)}`,
    usageDate: ev.measuredAt,
    usageType: ev.isRoaming ? 'mobileDataRoaming' : 'mobileDataDomestic',
    status: ev.reconciliationStatus === 'reconciled' ? 'rated' : 'received',
    '@type': 'Usage',
    usageSpecification: { id: 'telebey-mobile-usage-v1', name: 'Telebey Mobile Data/Voice/SMS Usage' },
    usageCharacteristic: [
      { name: 'source', value: ev.source },
      { name: 'eventId', value: ev.eventId },
      { name: 'subscriptionId', value: ev.subscriptionId },
      { name: 'dataMb', value: ev.dataMb },
      { name: 'voiceSec', value: ev.voiceSec },
      { name: 'smsCount', value: ev.smsCount },
      { name: 'isRoaming', value: ev.isRoaming },
      { name: 'countryCode', value: ev.countryCode },
      { name: 'networkName', value: ev.networkName }
    ]
  };
}

export function toTmf638Service(rec: SimLifecycleRecord, baseUrl: string) {
  const active = rec.state === 'active' || rec.state === 'enabled';
  const terminated = rec.state === 'terminated' || rec.state === 'deleted' || rec.state === 'replaced';
  return {
    id: rec.id,
    href: `${baseUrl}/api/v1/tmf/serviceInventory/v4/service?iccid=${encodeURIComponent(rec.iccid)}`,
    name: `Telebey ${rec.simKind === 'esim' ? 'eSIM' : 'SIM'} Service (${rec.countryCode})`,
    category: rec.simKind === 'esim' ? 'eSIMConnectivity' : 'PhysicalSIMConnectivity',
    serviceType: 'CFS',
    state: active ? 'active' : terminated ? 'terminated' : 'inactive',
    startDate: rec.createdAt,
    '@type': 'Service',
    serviceCharacteristic: [
      { name: 'iccid', value: rec.iccid },
      { name: 'eid', value: rec.eid ?? '' },
      { name: 'lifecycleState', value: rec.state },
      { name: 'providerId', value: rec.providerId },
      { name: 'smdpCertifiedPartner', value: rec.smdpCertified }
    ]
  };
}

export function toTmf641ServiceOrder(rec: SimLifecycleRecord, action: string, baseUrl: string) {
  return {
    id: `so_${rec.id}`,
    href: `${baseUrl}/api/v1/tmf/serviceOrdering/v4/serviceOrder?id=${encodeURIComponent(rec.id)}`,
    orderDate: rec.updatedAt,
    state: 'completed',
    '@type': 'ServiceOrder',
    tmf640ActivationStatus: rec.state === 'enabled' || rec.state === 'active' ? 'activated' : rec.state,
    serviceOrderItem: [
      {
        id: '1',
        action,
        state: 'completed',
        service: toTmf638Service(rec, baseUrl)
      }
    ]
  };
}

export function toTmf677UsageConsumptionReport(
  balance: {
    subscriptionId: string;
    totalDataMb: number;
    roamingDataMb: number;
    totalVoiceSec: number;
    totalSmsCount: number;
    allowanceMb: number;
    remainingDataMb: number;
    usedPct: number;
  },
  baseUrl: string
) {
  return {
    id: `ucr_${balance.subscriptionId}`,
    href: `${baseUrl}/api/v1/tmf/usageConsumption/v4/usageConsumptionReport?subscriptionId=${encodeURIComponent(balance.subscriptionId)}`,
    effectiveDate: new Date().toISOString(),
    '@type': 'UsageConsumptionReport',
    bucket: [
      {
        id: 'data_bucket',
        name: 'Mobile Data Allowance',
        usageType: 'data',
        isShared: false,
        remainingValue: { amount: balance.remainingDataMb, units: 'MB' },
        bucketCounter: [
          { counterType: 'usedTotal', value: { amount: balance.totalDataMb, units: 'MB' } },
          { counterType: 'usedRoaming', value: { amount: balance.roamingDataMb, units: 'MB' } },
          { counterType: 'allowanceTotal', value: { amount: balance.allowanceMb, units: 'MB' } },
          { counterType: 'usedPercent', value: { amount: balance.usedPct, units: '%' } }
        ]
      },
      {
        id: 'voice_sms_bucket',
        name: 'Voice & SMS Consumption',
        usageType: 'voice_sms',
        bucketCounter: [
          { counterType: 'voiceSeconds', value: { amount: balance.totalVoiceSec, units: 'sec' } },
          { counterType: 'smsCount', value: { amount: balance.totalSmsCount, units: 'messages' } }
        ]
      }
    ]
  };
}
