<script setup lang="ts">
useHead({ title: 'Diraco Pay ledger' });

/** The DIRO ledger check, and recording a provider payout from its settlement report. */
interface LedgerCheck { balanced: boolean; transactions: number; problems: string[]; balances: { account: string; currency: string; balance: number }[] }

const { call } = useDiracoPayApi();
const { mfaOn, code, refresh } = useDiroMfa();
const ledger = ref<LedgerCheck | null>(null);
const error = ref('');
const notice = ref('');
const busy = ref(false);
const f = reactive({ merchant: '', provider: 'mollie', providerSettlementId: '', amount: '', currency: 'EUR', mode: 'test' });

async function load() {
  try {
    ledger.value = await call<LedgerCheck>('/api/v1/diro/admin/ledger');
  } catch (err) {
    error.value = payError(err);
  }
}

/** "1.250,00" or "1250.00" → 125000 minor units; null when it isn't an amount. */
function toMinor(v: string): number | null {
  const s = v.trim().replace(/\s/g, '');
  const norm = /,\d{1,2}$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(norm)) return null;
  const n = Math.round(Number(norm) * 100);
  return n > 0 ? n : null;
}

async function settle() {
  error.value = ''; notice.value = '';
  const amount = toMinor(f.amount);
  if (!amount) { error.value = 'Enter the amount the provider paid out, like 1250.00.'; return; }
  busy.value = true;
  try {
    await call(`/api/v1/diro/admin/settlements/${encodeURIComponent(f.merchant.trim())}`, {
      method: 'POST', mfa: code.value.trim(),
      body: { provider: f.provider, providerSettlementId: f.providerSettlementId.trim(), amount, currency: f.currency, mode: f.mode },
    });
    notice.value = 'Payout recorded.';
    f.providerSettlementId = ''; f.amount = '';
    await load();
  } catch (err) {
    error.value = payError(err);
  } finally {
    busy.value = false;
  }
}

onMounted(() => { refresh(); load(); });
</script>

<template>
  <div class="cms-page">
    <div class="cms-head"><div><h1 class="cms-title">Ledger</h1><p class="cms-desc">A record of what the providers collected and owe; it is not money DIRO holds.</p></div></div>
    <PayTabs :mfa-on="mfaOn" needs-mfa />
    <p v-if="error" class="cms-error">{{ error }}</p>
    <p v-if="notice" class="cms-success">{{ notice }}</p>
    <section v-if="ledger" class="cms-card">
      <div class="pay-top"><h2 class="cms-card-title">Ledger check</h2><span class="cms-badge" :class="ledger.balanced ? 'published' : 'danger'">{{ ledger.balanced ? 'Balanced' : 'Unbalanced' }}</span></div>
      <p class="cms-muted">{{ ledger.transactions }} transactions. Entries are never changed: mistakes are corrected with reversing entries.</p>
      <p v-for="p in ledger.problems" :key="p" class="cms-error">{{ p }}</p>
      <div v-if="ledger.balances.length" class="cms-table-wrap"><table class="cms-table">
        <thead><tr><th>Account</th><th class="pay-num">Balance</th></tr></thead>
        <tbody><tr v-for="b in ledger.balances" :key="b.account + b.currency"><td><code>{{ b.account }}</code></td><td class="pay-num">{{ diroMoney(b.balance, b.currency) }}</td></tr></tbody>
      </table></div>
    </section>
    <section class="cms-card">
      <h2 class="cms-card-title">Record a provider payout</h2>
      <p class="cms-muted">From the provider's settlement report, after the money reached the merchant. It only records it.</p>
      <form class="pay-form" @submit.prevent="settle">
        <input v-model="f.merchant" class="form-input" required placeholder="Merchant account (C-…)" aria-label="Merchant" />
        <select v-model="f.provider" class="form-input" aria-label="Provider"><option>mollie</option><option>stripe</option></select>
        <input v-model="f.providerSettlementId" class="form-input" required placeholder="Provider's payout id" aria-label="Payout id" />
        <input v-model="f.amount" class="form-input" required inputmode="decimal" placeholder="Amount" aria-label="Amount" />
        <select v-model="f.currency" class="form-input" aria-label="Currency"><option>EUR</option><option>USD</option><option>GBP</option></select>
        <select v-model="f.mode" class="form-input" aria-label="Mode"><option>test</option><option>live</option></select>
        <input v-model="code" class="form-input" required inputmode="numeric" maxlength="6" placeholder="Authenticator code" aria-label="Authenticator code" />
        <button type="submit" class="btn btn-primary" :disabled="busy">Record payout</button>
      </form>
    </section>
  </div>
</template>

<style scoped>
.pay-top { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 0.5rem; }
.pay-num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.pay-form { display: grid; grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr)); gap: 0.75rem; margin-top: 0.75rem; }
</style>
