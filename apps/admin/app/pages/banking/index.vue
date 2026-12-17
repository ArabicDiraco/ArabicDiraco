<script setup lang="ts">
import type { BankOpsSummary } from '@arabicdiraco/sdk';

useHead({ title: 'Banking' });

const client = useArabicDiracoClient();
const summary = ref<BankOpsSummary | null>(null);
const error = ref('');

onMounted(async () => {
  try {
    summary.value = await client.bankingOps.summary();
  } catch (err) {
    error.value = errorMessage(err);
  }
});

const tiles = computed(() => {
  const s = summary.value;
  if (!s) return [];
  return [
    { label: 'Customers', value: s.customers, to: '/banking/customers' },
    { label: 'Active', value: s.activeCustomers, to: '/banking/customers?status=active' },
    { label: 'Waiting for verification', value: s.pendingVerification, to: '/banking/customers?status=pending' },
    { label: 'Open compliance cases', value: s.openCases, to: '/banking/cases' },
    { label: 'High severity', value: s.highSeverityCases, to: '/banking/cases' },
    { label: 'Transfers in review', value: s.transfersInReview, to: '/banking/transfers?status=compliance_review' },
    { label: 'Payments at the rail', value: s.transfersProcessing, to: '/banking/transfers?status=processing' },
  ];
});
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title">Banking</h1>
        <p class="cms-desc">
          Operations, compliance and support for Arabic Diraco banking. Providers only recommend; every KYC, screening and
          monitoring decision is made here by a person, and every view and action is in the audit trail.
        </p>
      </div>
    </div>
    <BankingSandboxNotice />
    <p v-if="error" class="cms-error">{{ error }}</p>
    <p v-else-if="!summary" class="cms-muted">Loading…</p>
    <template v-else>
      <div class="cms-grid">
        <NuxtLink v-for="t in tiles" :key="t.label" :to="t.to" class="cms-tile">
          <span class="cms-muted">{{ t.label }}</span>
          <strong class="bk-big">{{ t.value }}</strong>
        </NuxtLink>
      </div>
      <section class="cms-card">
        <h2 class="cms-card-title">Customer funds</h2>
        <p class="cms-card-desc">Available balances across customer accounts, from the sub-ledger.</p>
        <div class="cms-chips">
          <strong v-for="f in summary.customerFunds" :key="f.currency" class="bk-big">{{ bankMoney(f.available, f.currency) }}</strong>
          <span v-if="!summary.customerFunds.length" class="cms-muted">No customer money yet.</span>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.bk-big { font-size: 1.5rem; font-variant-numeric: tabular-nums; margin-right: 1.25rem; }
</style>
