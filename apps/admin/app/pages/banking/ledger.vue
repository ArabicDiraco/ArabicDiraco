<script setup lang="ts">
import type { BankAccount, BankActivity, BankPage, BankReconciliation } from '@arabicdiraco/sdk';

useHead({ title: 'Bank ledger' });

const client = useArabicDiracoClient();
const route = useRoute();
const router = useRouter();
const systemAccounts = ref<BankAccount[]>([]);
const postings = ref<BankPage<BankActivity> | null>(null);
const rec = ref<BankReconciliation | null>(null);
const error = ref('');
const notice = ref('');
const busy = ref(false);
const account = ref(String(route.query.account ?? ''));
const page = ref(1);

async function load() {
  try {
    const [s, p] = await Promise.all([
      client.bankingOps.systemAccounts(),
      client.bankingOps.postings({ account: account.value.trim(), page: page.value, pageSize: 50 }),
    ]);
    systemAccounts.value = s;
    postings.value = p;
  } catch (err) {
    error.value = errorMessage(err);
  }
}

function filter(n?: string) {
  if (n !== undefined) account.value = n;
  page.value = 1;
  router.replace({ query: { account: account.value || undefined } });
  load();
}

function go(p: number) {
  page.value = p;
  load();
}

async function reconcile() {
  busy.value = true;
  error.value = '';
  try {
    rec.value = await client.bankingOps.reconcile();
  } catch (err) {
    error.value = errorMessage(err);
  } finally {
    busy.value = false;
  }
}

// ---- sandbox funding ----
const fundOpen = ref(false);
const fund = reactive({ accountNumber: '', amount: '', description: 'Sandbox funding', key: '' });
function openFund() {
  Object.assign(fund, { accountNumber: '', amount: '', description: 'Sandbox funding', key: crypto.randomUUID() });
  fundOpen.value = true;
}
async function saveFund() {
  busy.value = true;
  error.value = '';
  notice.value = '';
  try {
    const line = await client.bankingOps.fund({
      accountNumber: fund.accountNumber.replace(/\s+/g, '').toUpperCase(),
      amount: fund.amount.trim(),
      description: fund.description.trim() || undefined,
      idempotencyKey: fund.key,
    });
    notice.value = `Posted ${line.transactionReference}: ${bankMoney(line.amount, line.currency, true)} to ${bankAccountNumber(line.accountNumber)}.`;
    fundOpen.value = false;
    await load();
  } catch (err) {
    error.value = errorMessage(err);
    fund.key = crypto.randomUUID();
  } finally {
    busy.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title">Bank ledger</h1>
        <p class="cms-desc">
          The customer sub-ledger: every balance is the sum of its postings, each transaction balances per currency, and
          nothing posted can be changed. Reconciliation checks all of that again, plus holds and payment-rail records.
        </p>
      </div>
      <div class="cms-actions">
        <button type="button" class="btn btn-secondary" :disabled="busy" @click="openFund">Fund an account (sandbox)</button>
        <button type="button" class="btn btn-primary" :disabled="busy" @click="reconcile">Run reconciliation</button>
      </div>
    </div>
    <BankingSandboxNotice />
    <p v-if="error" class="cms-error">{{ error }}</p>
    <p v-if="notice" class="cms-success">{{ notice }}</p>

    <section v-if="rec" class="cms-card" data-testid="bank-reconciliation">
      <div class="cms-chips">
        <span class="cms-badge" :class="rec.balanced ? 'published' : 'danger'">{{ rec.balanced ? 'Balanced' : 'Issues found' }}</span>
        <span class="cms-muted">{{ bankDate(rec.ranAtUtc) }} · {{ rec.accountsChecked }} accounts · {{ rec.transactionsChecked }} transactions ·
          {{ rec.transfersChecked }} transfers · {{ rec.railRecordsChecked }} rail records</span>
      </div>
      <ul v-if="rec.issues.length" class="bk-list">
        <li v-for="(i, n) in rec.issues" :key="n"><span class="cms-badge danger">{{ i.check }}</span> <span class="cms-mono">{{ i.subject }}</span>: {{ i.detail }}</li>
      </ul>
    </section>

    <section class="cms-card">
      <h2 class="cms-card-title">System accounts</h2>
      <p class="cms-card-desc">Settlement, FX position, fees and sandbox funding, one per currency.</p>
      <div class="cms-table-wrap">
        <table class="cms-table">
          <thead><tr><th>Account</th><th>Status</th><th class="bk-num">Ledger balance</th></tr></thead>
          <tbody>
            <tr v-for="a in systemAccounts" :key="a.id">
              <td><button type="button" class="btn btn-ghost btn-sm cms-mono" @click="filter(a.number)">{{ a.number }}</button></td>
              <td><span class="cms-badge" :class="bankBadge(a.status)">{{ bankLabel(a.status) }}</span></td>
              <td class="bk-num">{{ bankMoney(a.balance.ledger, a.currency) }}</td>
            </tr>
            <tr v-if="!systemAccounts.length"><td colspan="3" class="cms-muted">None yet: they open with the first posting in each currency.</td></tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="cms-card">
      <div class="bk-head">
        <h2 class="cms-card-title">Postings</h2>
        <form class="cms-toolbar" @submit.prevent="filter()">
          <input v-model="account" class="form-input cms-mono" placeholder="ADC… or SYS-…" aria-label="Account number" />
          <button type="submit" class="btn btn-secondary btn-sm">Filter</button>
          <button v-if="account" type="button" class="btn btn-ghost btn-sm" @click="filter('')">Clear</button>
        </form>
      </div>
      <div v-if="postings" class="cms-table-wrap">
        <table class="cms-table">
          <thead><tr><th>Posted</th><th>Transaction</th><th>Kind</th><th>Account</th><th class="bk-num">Amount</th><th class="bk-num">Balance after</th></tr></thead>
          <tbody>
            <tr v-for="p in postings.items" :key="p.postingId">
              <td class="cms-muted">{{ bankDate(p.postedAtUtc) }}</td>
              <td><span class="cms-mono">{{ p.transactionReference }}</span><div class="cms-muted">{{ p.description }}</div></td>
              <td>{{ bankLabel(p.kind) }}</td>
              <td class="cms-mono cms-muted">{{ bankAccountNumber(p.accountNumber) }}</td>
              <td class="bk-num" :class="{ 'bk-pos': !p.amount.startsWith('-') }">{{ bankMoney(p.amount, p.currency, true) }}</td>
              <td class="bk-num">{{ bankMoney(p.balanceAfter, p.currency) }}</td>
            </tr>
            <tr v-if="!postings.items.length"><td colspan="6" class="cms-muted">No postings.</td></tr>
          </tbody>
        </table>
        <Pagination :page="postings.page" :page-size="postings.pageSize" :total-count="postings.total" @change="go" />
      </div>
    </section>

    <AppModal :open="fundOpen" title="Fund an account (sandbox)" size="sm" :busy="busy" @close="fundOpen = false">
      <form id="bk-fund" class="cms-form" @submit.prevent="saveFund">
        <p class="w-full cms-muted">
          Simulated money only. Posted as a ledger transaction against the sandbox funding account, never as a balance
          edit. A second click sends the same key and returns the first posting.
        </p>
        <div class="cms-field w-full">
          <label class="cms-label" for="bk-fund-acc">Account number<span class="req">*</span></label>
          <input id="bk-fund-acc" v-model="fund.accountNumber" class="form-input cms-mono" placeholder="ADC…" />
        </div>
        <div class="cms-field w-half">
          <label class="cms-label" for="bk-fund-amt">Amount<span class="req">*</span></label>
          <input id="bk-fund-amt" v-model="fund.amount" class="form-input" inputmode="decimal" placeholder="1000.00" />
        </div>
        <div class="cms-field w-half">
          <label class="cms-label" for="bk-fund-desc">Description</label>
          <input id="bk-fund-desc" v-model="fund.description" class="form-input" maxlength="140" />
        </div>
      </form>
      <template #footer>
        <button type="button" class="btn btn-secondary" :disabled="busy" @click="fundOpen = false">Cancel</button>
        <button type="submit" form="bk-fund" class="btn btn-primary" :disabled="busy || !fund.accountNumber.trim() || !/^\d+(\.\d{1,2})?$/.test(fund.amount.trim())">Post</button>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
.bk-num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.bk-pos { color: var(--success); }
.bk-head { display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap; margin-bottom: 0.75rem; }
.bk-list { list-style: none; padding: 0; margin: 0.75rem 0 0; display: flex; flex-direction: column; gap: 0.5rem; font-size: 0.875rem; }
</style>
