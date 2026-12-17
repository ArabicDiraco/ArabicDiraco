<script setup lang="ts">
import type { BankCase } from '@arabicdiraco/sdk';

const route = useRoute();
const id = computed(() => String(route.params.id));
useHead({ title: 'Compliance case' });

const client = useArabicDiracoClient();
const kase = ref<BankCase | null>(null);
const error = ref('');
const notice = ref('');
const busy = ref(false);
const decision = reactive({ outcome: '', note: '' });
const note = ref('');

const evidence = computed(() => {
  const raw = kase.value?.evidence;
  if (!raw) return '';
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
});

async function load() {
  try {
    kase.value = await client.bankingOps.case(id.value);
    decision.outcome ||= kase.value.allowedOutcomes[0] ?? '';
  } catch (err) {
    error.value = errorMessage(err);
  }
}

async function run(work: () => Promise<unknown>, done: string) {
  busy.value = true;
  error.value = '';
  notice.value = '';
  try {
    await work();
    notice.value = done;
    await load();
  } catch (err) {
    error.value = errorMessage(err);
  } finally {
    busy.value = false;
  }
}

const decide = () => run(() => client.bankingOps.decideCase(id.value, { outcome: decision.outcome, note: decision.note.trim() }), 'Decision recorded.');
const assign = () => run(() => client.bankingOps.updateCase(id.value, { assignToMe: true, status: 'in_review', note: note.value.trim() || undefined }), 'Assigned to you.');
const escalate = () => run(() => client.bankingOps.updateCase(id.value, { status: 'escalated', note: note.value.trim() || undefined }), 'Escalated.');

const outcomeHelp: Record<string, string> = {
  verified: 'Identity checked: the customer becomes active.',
  rejected: 'Identity not accepted: the customer is restricted.',
  cleared: 'No concern: the beneficiary or payment goes ahead.',
  confirmed: 'Concern confirmed: the payment is rejected or the customer restricted, and a suspicious-activity review opens.',
  reported: 'Reported to the authority outside this system (sandbox: nothing is sent).',
};

onMounted(load);
</script>

<template>
  <div class="cms-page">
    <nav class="cms-crumbs"><NuxtLink to="/banking/cases">Compliance cases</NuxtLink> / <span class="cms-mono">{{ kase?.reference }}</span></nav>
    <BankingSandboxNotice />
    <p v-if="error" class="cms-error">{{ error }}</p>
    <p v-if="notice" class="cms-success">{{ notice }}</p>
    <template v-if="kase">
      <div class="cms-head">
        <div>
          <h1 class="cms-title">{{ bankLabel(kase.type) }} · {{ kase.customerName }}</h1>
          <p class="cms-desc">{{ kase.reason }}</p>
        </div>
        <div class="cms-chips">
          <span class="cms-badge" :class="bankBadge(kase.severity)">{{ bankLabel(kase.severity) }}</span>
          <span class="cms-badge" :class="bankBadge(kase.status)">{{ bankLabel(kase.status) }}</span>
        </div>
      </div>

      <section class="cms-card">
        <dl class="bk-facts">
          <dt>Customer</dt><dd><NuxtLink :to="`/banking/customers/${kase.customerReference}`">{{ kase.customerName }}</NuxtLink> <span class="cms-mono cms-muted">{{ kase.customerReference }}</span></dd>
          <template v-if="kase.transferReference"><dt>Transfer</dt><dd class="cms-mono">{{ kase.transferReference }}</dd></template>
          <template v-if="kase.provider"><dt>Provider</dt><dd class="cms-mono">{{ kase.provider }} · {{ kase.providerReference }}</dd></template>
          <dt>Opened</dt><dd>{{ bankDate(kase.createdAtUtc) }}</dd>
          <template v-if="kase.outcome">
            <dt>Outcome</dt><dd><span class="cms-badge" :class="bankBadge(kase.outcome)">{{ bankLabel(kase.outcome) }}</span> {{ bankDate(kase.decidedAtUtc) }}</dd>
            <dt>Decision note</dt><dd>{{ kase.decisionNote }}</dd>
          </template>
        </dl>
        <template v-if="evidence">
          <h3 class="cms-card-title">Evidence</h3>
          <pre class="bk-pre cms-mono">{{ evidence }}</pre>
        </template>
      </section>

      <div v-if="kase.status !== 'closed'" class="bk-two">
        <section class="cms-card">
          <h2 class="cms-card-title">Decide</h2>
          <form class="cms-form" @submit.prevent="decide">
            <div class="cms-field w-full">
              <label class="cms-label" for="bk-outcome">Outcome</label>
              <select id="bk-outcome" v-model="decision.outcome" class="form-input cms-select">
                <option v-for="o in kase.allowedOutcomes" :key="o" :value="o">{{ bankLabel(o) }}</option>
              </select>
              <span class="cms-hint">{{ outcomeHelp[decision.outcome] }}</span>
            </div>
            <div class="cms-field w-full">
              <label class="cms-label" for="bk-note">Reasoning<span class="req">*</span></label>
              <textarea id="bk-note" v-model="decision.note" class="form-input" rows="3" maxlength="2000" />
            </div>
            <div class="cms-actions w-full">
              <button type="submit" class="btn btn-primary" :disabled="busy || !decision.outcome || decision.note.trim().length < 5">Record decision</button>
            </div>
          </form>
        </section>
        <section class="cms-card">
          <h2 class="cms-card-title">Work on it</h2>
          <form class="cms-form" @submit.prevent="assign">
            <div class="cms-field w-full">
              <label class="cms-label" for="bk-wnote">Note</label>
              <input id="bk-wnote" v-model="note" class="form-input" maxlength="2000" />
            </div>
            <div class="cms-actions w-full">
              <button type="submit" class="btn btn-secondary" :disabled="busy">Assign to me</button>
              <button type="button" class="btn btn-secondary" :disabled="busy || kase.status === 'escalated'" @click="escalate">Escalate</button>
            </div>
          </form>
        </section>
      </div>
    </template>
  </div>
</template>

<style scoped>
.bk-two { display: grid; grid-template-columns: repeat(auto-fit, minmax(20rem, 1fr)); gap: 1rem; }
.bk-facts { display: grid; grid-template-columns: max-content 1fr; gap: 0.4rem 1rem; font-size: 0.875rem; margin-bottom: 1rem; }
.bk-facts dt { color: var(--muted-foreground); }
.bk-pre { white-space: pre-wrap; overflow-wrap: anywhere; font-size: 0.8125rem; background: var(--muted); padding: 0.75rem; border-radius: var(--radius-md); }
</style>
