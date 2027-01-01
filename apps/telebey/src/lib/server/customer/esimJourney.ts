import { memberLines, type MemberLine } from '../memberLines';
import { spnStatus } from '../supplier';
import type { CustomerIdentityActor } from './superAppHub';

/**
 * 10-Step eSIM Customer Journey Engine (Next Level 11 — Section 4).
 *
 * Guarantees:
 * - Never claims an eSIM is activated until provider confirmation (`status === 'active'` + `activatedAt`) is received.
 * - Generates real iOS 17.4+ Universal Links (no private Apple MNO carrier entitlement required)
 *   and Android 9+ (API 28+) EuiccManager LPA strings.
 * - Preserves Dubai SPN truthfulness (custom SPN TELEBEY is NOT promised until real Dubai du/Etisalat verification).
 */

export interface EsimWorkflowStep {
  step: number;
  key: string;
  label: string;
  status: 'completed' | 'current' | 'pending';
}

function parseLpa(activationCode: string | null | undefined) {
  const raw = (activationCode ?? '').trim();
  if (!raw.startsWith('LPA:1$')) {
    return { lpaString: null, smdpAddress: null, matchingId: null };
  }
  const parts = raw.split('$');
  return {
    lpaString: raw,
    smdpAddress: parts[1] || null,
    matchingId: parts[2] || null
  };
}

function buildInstallInstructions(sim: MemberLine) {
  const { lpaString, smdpAddress, matchingId } = parseLpa(sim.activationCode);
  const iosUniversalLink = lpaString
    ? `https://esimsetup.apple.com/esim_qrcode_provisioning?carddata=${encodeURIComponent(lpaString)}`
    : null;

  return {
    readyForInstall: Boolean(lpaString),
    lpaString,
    smdpAddress,
    matchingId,
    apn: sim.apn || 'internet',
    ios: {
      minimumVersionForUniversalLink: 'iOS 17.4+',
      universalLink: iosUniversalLink,
      entitlementRequired: false,
      steps: [
        'Ensure your iPhone is unlocked and connected to Wi-Fi.',
        iosUniversalLink
          ? 'Tap "Install eSIM on iPhone" (opens Apple native Universal Link setup) or scan the QR code under Settings > Cellular > Add eSIM.'
          : 'Open Settings > Cellular > Add eSIM once provider provisioning delivers your LPA activation code.',
        'Turn on Data Roaming for the Telebey travel line when arriving at your destination.'
      ]
    },
    android: {
      minimumVersionForEuicc: 'Android 9+ (API 28+)',
      euiccLpaPayload: lpaString,
      steps: [
        'Ensure your Android phone is eSIM-capable, unlocked, and connected to Wi-Fi.',
        'Tap "Install via Android eSIM Manager" (EuiccManager) or open Settings > Network & Internet > SIMs > Add eSIM and scan the QR code.',
        'Enable Mobile Data and Data Roaming for the Telebey profile once activated.'
      ]
    }
  };
}

function build10StepJourney(sim: MemberLine | null): EsimWorkflowStep[] {
  const provisioned = Boolean(sim && (sim.activationCode || sim.status === 'assigned' || sim.status === 'pending' || sim.status === 'active'));
  const activated = Boolean(sim && sim.status === 'active' && sim.activatedAt);
  const hasUsage = Boolean(sim && sim.usageAt && sim.usageSource === 'supplier');

  const states: Array<{ key: string; label: string; done: boolean }> = [
    { key: 'browse_esims', label: 'Browse available eSIM products', done: true },
    { key: 'select_destination', label: 'Select destination or country', done: Boolean(sim?.country || sim?.planId) },
    { key: 'compare_packages', label: 'Compare packages', done: Boolean(sim?.planId) },
    { key: 'purchase_esim', label: 'Purchase eSIM', done: Boolean(sim) },
    { key: 'provisioning_confirmed', label: 'Receive provider provisioning confirmation', done: provisioned },
    { key: 'install_instructions', label: 'Access iOS & Android installation instructions', done: provisioned },
    { key: 'install_esim', label: 'Install eSIM profile on device', done: Boolean(sim && (sim.status === 'pending' || activated)) },
    { key: 'activation_confirmed', label: 'Track provider-confirmed activation', done: activated },
    { key: 'monitor_usage', label: 'Monitor confirmed carrier usage', done: hasUsage },
    { key: 'topup_ready', label: 'Purchase additional data when needed', done: activated }
  ];

  let foundCurrent = false;
  return states.map((s, idx) => {
    if (s.done) return { step: idx + 1, key: s.key, label: s.label, status: 'completed' };
    if (!foundCurrent) {
      foundCurrent = true;
      return { step: idx + 1, key: s.key, label: s.label, status: 'current' };
    }
    return { step: idx + 1, key: s.key, label: s.label, status: 'pending' };
  });
}

export async function buildCustomerEsimExperience(user: CustomerIdentityActor, simId?: string) {
  const sims = (await memberLines(user as Parameters<typeof memberLines>[0])).filter((s) => !s.hidden && s.simType === 'esim');
  const selected = simId ? sims.find((s) => s.id === simId || s.iccid === simId) ?? null : sims[0] ?? null;

  return {
    spnGovernance: spnStatus(),
    totalEsims: sims.length,
    selectedEsim: selected
      ? {
          id: selected.id,
          iccid: selected.iccid,
          planName: selected.planName,
          country: selected.country,
          status: selected.status,
          activationConfirmedByProvider: selected.status === 'active' && Boolean(selected.activatedAt),
          activatedAt: selected.activatedAt ?? null,
          expiresAt: selected.expiresAt ?? null,
          dataUsedMb: selected.dataUsedMb,
          dataLimitMb: selected.planDataLimitMb,
          usageConfirmedByProvider: Boolean(selected.usageAt),
          install: buildInstallInstructions(selected)
        }
      : null,
    workflow: build10StepJourney(selected),
    allEsims: sims.map((s) => ({
      id: s.id,
      iccid: s.iccid,
      planName: s.planName,
      status: s.status,
      activationConfirmedByProvider: s.status === 'active' && Boolean(s.activatedAt)
    }))
  };
}
