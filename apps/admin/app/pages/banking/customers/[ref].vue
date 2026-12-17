<script setup lang="ts">
import type { BankAccount, BankOpsCustomer } from '@arabicdiraco/sdk';

const route = useRoute();
const ref_ = computed(() => String(route.params.ref));
useHead({ title: () => `Bank customer ${ref_.value}` });

const client = useArabicDiracoClient();
const detail = ref<BankOpsCustomer | null>(null);
const error = ref('');
const notice = ref('');
const busy = ref(false);

async function load() {
  error.value = '';
  try {
    detail.value = await client.bankingOps.customer(ref_.value);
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

// ---- status and risk ----
const sform = reactive({ status: '', riskRating: '', reason: '' });
function saveStatus() {
  return run(async () => {
    await client.bankingOps.setCustomerStatus(ref_.value, {
      status: sform.status || undefined,
      riskRating: sform.riskRating || undefined,
      reason: sform.reason.trim(),
    });
    Object.assign(sform, { status: '', riskRating: '', reason: '' });
  }, 'Customer updated.');
}

const rescreen = () => run(() => client.bankingOps.rescreen(ref_.value), 'Screened again. A match opens a case.');

// ---- account freeze ----
const freezing = ref<BankAccount | null>(null);
const freezeReason = ref('');
function confirmFreeze() {
  const a = freezing.value;
  if (!a) return;
  return run(async () => {
    await client.bankingOps.setAccountStatus(a.id, { status: a.status === 'frozen' ? 'active' : 'frozen', reason: freezeReason.value.trim() });
    freezing.value = null;
    freezeReason.value = '';
  }, 'Account updated.');
}

onMounted(load);
</script>

<template>
  <div class="cms-page">
    <nav class="cms-crumbs"><NuxtLink to="/banking/customers">Bank customers</NuxtLink> / <span class="cms-mono">{{ ref_ }}</span></nav>
    <BankingSandboxNotice />
    <p v-if="error" class="cms-error">{{ error }}</p>
    <p v-if="notice" class="cms-success">{{ notice }}</p>
    <template v-if="detail">
      <div class="cms-head">
        <div>
          <h1 class="cms-title">{{ detail.customer.displayName }}</h1>
          <p class="cms-desc">
            {{ bankLabel(detail.customer.type) }} · <span class="cms-mono">{{ detail.customer.reference }}</span>
            <template v-if="detail.customer.isSynthetic"> · synthetic data</template>
          </p>
        </div>
        <div class="cms-chips">
          <span class="cms-badge" :class="bankBadge(detail.customer.status)">{{ bankLabel(detail.customer.status) }}</span>
          <span class="cms-badge" :class="bankBadge(detail.customer.verificationStatus)">Verification: {{ bankLabel(detail.customer.verificationStatus) }}</span>
          <span class="cms-badge" :class="bankBadge(detail.customer.riskRating)">Risk: {{ bankLabel(detail.customer.riskRating) }}</span>
        </div>
      </div>

      <div class="bk-two">
        <section class="cms-card">
          <h2 class="cms-card-title">File</h2>
          <dl class="bk-facts">
            <dt>Legal name</dt><dd>{{ detail.customer.legalName }}</dd>
            <dt>Email</dt><dd>{{ detail.customer.email }}</dd>
            <dt>Phone</dt><dd>{{ detail.customer.phone || '—' }}</dd>
            <dt>Country</dt><dd>{{ detail.customer.countryCode }}</dd>
            <template v-if="detail.customer.dateOfBirth"><dt>Date of birth</dt><dd>{{ detail.customer.dateOfBirth }}</dd></template>
            <template v-if="detail.customer.registrationNumber"><dt>Registration no.</dt><dd>{{ detail.customer.registrationNumber }}</dd></template>
            <template v-if="detail.customer.dualApprovalThreshold"><dt>Second approval from</dt><dd>{{ detail.customer.dualApprovalThreshold }}</dd></template>
            <dt>Risk score</dt><dd>{{ detail.risk.score }} ({{ bankLabel(detail.risk.rating) }})</dd>
            <dt>Risk factors</dt><dd>{{ detail.risk.reasons?.join(' · ') || '—' }}</dd>
            <dt>Opened</dt><dd>{{ bankDate(detail.customer.createdAtUtc) }}</dd>
          </dl>
        </section>
        <section class="cms-card">
          <h2 class="cms-card-title">Status and risk</h2>
          <p class="cms-card-desc">A customer becomes active only after verification. Risk can't be set below what the rules give.</p>
          <form class="cms-form" @submit.prevent="saveStatus">
            <div class="cms-field w-half">
              <label class="cms-label" for="bk-status">Status</label>
              <select id="bk-status" v-model="sform.status" class="form-input cms-select">
                <option value="">Keep</option>
                <option v-for="s in ['active', 'restricted', 'closed']" :key="s" :value="s">{{ bankLabel(s) }}</option>
              </select>
            </div>
            <div class="cms-field w-half">
              <label class="cms-label" for="bk-risk">Risk rating</label>
              <select id="bk-risk" v-model="sform.riskRating" class="form-input cms-select">
                <option value="">Keep</option>
                <option v-for="s in ['low', 'medium', 'high']" :key="s" :value="s">{{ bankLabel(s) }}</option>
              </select>
            </div>
            <div class="cms-field w-full">
              <label class="cms-label" for="bk-reason">Reason<span class="req">*</span></label>
              <input id="bk-reason" v-model="sform.reason" class="form-input" maxlength="500" />
            </div>
            <div class="cms-actions w-full">
              <button type="submit" class="btn btn-primary" :disabled="busy || (!sform.status && !sform.riskRating) || sform.reason.trim().length < 5">Save</button>
              <button type="button" class="btn btn-secondary" :disabled="busy" @click="rescreen">Screen again</button>
            </div>
          </form>
        </section>
      </div>

      <section class="cms-card">
        <h2 class="cms-card-title">Accounts</h2>
        <div class="cms-table-wrap">
          <table class="cms-table">
            <thead><tr><th>Account</th><th>Status</th><th class="bk-num">Ledger</th><th class="bk-num">Available</th><th class="bk-num">On hold</th><th /></tr></thead>
            <tbody>
              <tr v-for="a in detail.accounts" :key="a.id">
                <td>{{ a.name }}<div class="cms-muted cms-mono">{{ bankAccountNumber(a.number) }}</div></td>
                <td><span class="cms-badge" :class="bankBadge(a.status)">{{ bankLabel(a.status) }}</span></td>
                <td class="bk-num">{{ bankMoney(a.balance.ledger, a.currency) }}</td>
                <td class="bk-num">{{ bankMoney(a.balance.available, a.currency) }}</td>
                <td class="bk-num">{{ bankMoney(a.balance.held, a.currency) }}</td>
                <td class="bk-num">
                  <button v-if="a.status !== 'closed'" type="button" class="btn btn-ghost btn-sm" @click="freezing = a">
                    {{ a.status === 'frozen' ? 'Unfreeze' : 'Freeze' }}
                  </button>
                  <NuxtLink :to="`/banking/ledger?account=${a.number}`" class="btn btn-ghost btn-sm">Postings</NuxtLink>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <div class="bk-two">
        <section class="cms-card">
          <h2 class="cms-card-title">Authorised users</h2>
          <ul class="bk-list">
            <li v-for="m in detail.members" :key="m.id">{{ m.name }} <span class="cms-muted">{{ m.email }}</span> · {{ bankLabel(m.role) }}</li>
          </ul>
        </section>
        <section class="cms-card">
          <h2 class="cms-card-title">Compliance cases</h2>
          <ul class="bk-list">
            <li v-for="k in detail.cases" :key="k.id">
              <NuxtLink :to="`/banking/cases/${k.id}`" class="cms-mono">{{ k.reference }}</NuxtLink>
              · {{ bankLabel(k.type) }} <span class="cms-badge" :class="bankBadge(k.status)">{{ bankLabel(k.status) }}</span>
            </li>
            <li v-if="!detail.cases.length" class="cms-muted">None.</li>
          </ul>
        </section>
      </div>
    </template>

    <AppModal :open="!!freezing" :title="freezing?.status === 'frozen' ? 'Unfreeze account' : 'Freeze account'" size="sm" :busy="busy" @close="freezing = null">
      <form id="bk-freeze" class="cms-form" @submit.prevent="confirmFreeze">
        <p class="w-full cms-muted">
          {{ freezing?.status === 'frozen' ? 'Money can move again from' : 'No money can leave' }}
          <span class="cms-mono">{{ bankAccountNumber(freezing?.number) }}</span>. The customer is notified.
        </p>
        <div class="cms-field w-full">
          <label class="cms-label" for="bk-freeze-reason">Reason<span class="req">*</span></label>
          <input id="bk-freeze-reason" v-model="freezeReason" class="form-input" maxlength="500" />
        </div>
      </form>
      <template #footer>
        <button type="button" class="btn btn-secondary" :disabled="busy" @click="freezing = null">Cancel</button>
        <button type="submit" form="bk-freeze" class="btn btn-primary" :disabled="busy || freezeReason.trim().length < 5">Confirm</button>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
.bk-two { display: grid; grid-template-columns: repeat(auto-fit, minmax(20rem, 1fr)); gap: 1rem; }
.bk-facts { display: grid; grid-template-columns: max-content 1fr; gap: 0.4rem 1rem; font-size: 0.875rem; }
.bk-facts dt { color: var(--muted-foreground); }
.bk-num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.bk-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 0.5rem; font-size: 0.875rem; }
</style>
