<script setup lang="ts">
import type { BankPage, BankTransfer } from '@arabicdiraco/sdk';

useHead({ title: 'Bank transfers' });

const client = useArabicDiracoClient();
const route = useRoute();
const data = ref<BankPage<BankTransfer> | null>(null);
const error = ref('');
const notice = ref('');
const busy = ref(false);
const status = ref(String(route.query.status ?? ''));
const page = ref(1);
const statuses = ['pending_approval', 'compliance_review', 'processing', 'completed', 'rejected', 'failed', 'returned', 'cancelled'];

async function load() {
  try {
    data.value = await client.bankingOps.transfers({ status: status.value, page: page.value, pageSize: 25 });
  } catch (err) {
    error.value = errorMessage(err);
  }
}

watch(status, () => {
  page.value = 1;
  load();
});

function go(p: number) {
  page.value = p;
  load();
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

// ---- sandbox rail outcome ----
const railFor = ref<BankTransfer | null>(null);
const rail = reactive({ outcome: 'completed' as 'completed' | 'failed' | 'returned', reason: '' });
function openRail(t: BankTransfer) {
  railFor.value = t;
  Object.assign(rail, { outcome: t.status === 'completed' ? 'returned' : 'completed', reason: '' });
}
const saveRail = () => {
  const t = railFor.value;
  if (!t) return;
  return run(async () => {
    await client.bankingOps.railOutcome(t.id, { outcome: rail.outcome, reason: rail.reason.trim() || undefined });
    railFor.value = null;
  }, 'Rail outcome recorded.');
};

// ---- reversal: maker-checker through the approval queue ----
const reverseFor = ref<BankTransfer | null>(null);
const reverseReason = ref('');
const requestReversal = () => {
  const t = reverseFor.value;
  if (!t?.transactionId) return;
  return run(async () => {
    await client.cms.requestApproval({
      operation: 'banking.reverse',
      input: { transaction: t.transactionId, reason: reverseReason.value.trim() },
      reason: reverseReason.value.trim(),
    });
    reverseFor.value = null;
    reverseReason.value = '';
  }, 'Reversal requested. A second person approves it in Approvals; nothing moves until then.');
};

const canReverse = (t: BankTransfer) => t.status === 'completed' && !!t.transactionId && t.type !== 'external';

onMounted(load);
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title">Bank transfers</h1>
        <p class="cms-desc">
          Every customer payment and its state. External payments wait at the sandbox rail until its outcome is recorded
          here. Corrections are compensating transactions, requested here and approved by a second person.
        </p>
      </div>
      <NuxtLink to="/security/approvals" class="btn btn-secondary">Approvals</NuxtLink>
    </div>
    <BankingSandboxNotice />
    <div class="cms-tabs" role="tablist" aria-label="Status">
      <button type="button" role="tab" class="cms-tab" :class="{ active: status === '' }" :aria-selected="status === ''" @click="status = ''">All</button>
      <button v-for="s in statuses" :key="s" type="button" role="tab" class="cms-tab" :class="{ active: status === s }" :aria-selected="status === s" @click="status = s">{{ bankLabel(s) }}</button>
    </div>
    <p v-if="error" class="cms-error">{{ error }}</p>
    <p v-if="notice" class="cms-success">{{ notice }}</p>
    <section v-if="data" class="cms-card">
      <div class="cms-table-wrap">
        <table class="cms-table">
          <thead><tr><th>Transfer</th><th>Type</th><th>From</th><th>To</th><th>Status</th><th class="bk-num">Amount</th><th /></tr></thead>
          <tbody>
            <tr v-for="t in data.items" :key="t.id">
              <td class="cms-mono">{{ t.reference }}<div class="cms-muted">{{ bankDate(t.createdAtUtc) }}</div></td>
              <td>{{ bankLabel(t.type) }}<div v-if="t.rail" class="cms-muted cms-mono">{{ t.rail }}</div></td>
              <td class="cms-mono cms-muted">{{ bankAccountNumber(t.fromAccountNumber) }}</td>
              <td>{{ t.beneficiaryName || '' }}<div class="cms-mono cms-muted">{{ bankAccountNumber(t.toAccountNumber) }}</div></td>
              <td>
                <span class="cms-badge" :class="bankBadge(t.status)">{{ bankLabel(t.status) }}</span>
                <div v-if="t.statusReason" class="cms-muted">{{ t.statusReason }}</div>
              </td>
              <td class="bk-num">
                {{ bankMoney(t.amount, t.currency) }}
                <div v-if="t.creditCurrency !== t.currency" class="cms-muted">→ {{ bankMoney(t.creditAmount, t.creditCurrency) }}</div>
                <div v-if="t.fee && !/^0*(\.0*)?$/.test(t.fee)" class="cms-muted">fee {{ bankMoney(t.fee, t.currency) }}</div>
              </td>
              <td class="bk-num">
                <button v-if="t.type === 'external' && (t.status === 'processing' || t.status === 'completed')" type="button" class="btn btn-ghost btn-sm" @click="openRail(t)">Rail outcome</button>
                <button v-if="canReverse(t)" type="button" class="btn btn-ghost btn-sm" @click="reverseFor = t">Request reversal</button>
              </td>
            </tr>
            <tr v-if="!data.items.length"><td colspan="7" class="cms-muted">No transfers.</td></tr>
          </tbody>
        </table>
      </div>
      <Pagination :page="data.page" :page-size="data.pageSize" :total-count="data.total" @change="go" />
    </section>

    <AppModal :open="!!railFor" title="Rail outcome (sandbox)" size="sm" :busy="busy" @close="railFor = null">
      <form id="bk-rail" class="cms-form" @submit.prevent="saveRail">
        <p class="w-full cms-muted">Stands in for the payment provider's callback for <span class="cms-mono">{{ railFor?.reference }}</span>.</p>
        <div class="cms-field w-full">
          <label class="cms-label" for="bk-rail-outcome">Outcome</label>
          <select id="bk-rail-outcome" v-model="rail.outcome" class="form-input cms-select">
            <template v-if="railFor?.status === 'processing'">
              <option value="completed">Completed: money leaves, fee is taken</option>
              <option value="failed">Failed: the hold is released</option>
            </template>
            <option v-else value="returned">Returned: money comes back (fee is kept)</option>
          </select>
        </div>
        <div class="cms-field w-full">
          <label class="cms-label" for="bk-rail-reason">Reason</label>
          <input id="bk-rail-reason" v-model="rail.reason" class="form-input" maxlength="300" />
        </div>
      </form>
      <template #footer>
        <button type="button" class="btn btn-secondary" :disabled="busy" @click="railFor = null">Cancel</button>
        <button type="submit" form="bk-rail" class="btn btn-primary" :disabled="busy">Record</button>
      </template>
    </AppModal>

    <AppModal :open="!!reverseFor" title="Request a reversal" size="sm" :busy="busy" @close="reverseFor = null">
      <form id="bk-reverse" class="cms-form" @submit.prevent="requestReversal">
        <p class="w-full cms-muted">
          Posts a compensating transaction for <span class="cms-mono">{{ reverseFor?.reference }}</span>
          ({{ bankMoney(reverseFor?.amount, reverseFor?.currency ?? '') }}). Postings are never changed or deleted. A second
          person must approve; the reversal fails if the receiver no longer has the money.
        </p>
        <div class="cms-field w-full">
          <label class="cms-label" for="bk-reverse-reason">Reason<span class="req">*</span></label>
          <input id="bk-reverse-reason" v-model="reverseReason" class="form-input" maxlength="300" />
        </div>
      </form>
      <template #footer>
        <button type="button" class="btn btn-secondary" :disabled="busy" @click="reverseFor = null">Cancel</button>
        <button type="submit" form="bk-reverse" class="btn btn-primary" :disabled="busy || reverseReason.trim().length < 5">Request</button>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
.bk-num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
</style>
