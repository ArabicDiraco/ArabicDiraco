<script setup lang="ts">
import type { BankCase, BankPage } from '@arabicdiraco/sdk';

useHead({ title: 'Compliance cases' });

const client = useArabicDiracoClient();
const route = useRoute();
const data = ref<BankPage<BankCase> | null>(null);
const error = ref('');
const status = ref(String(route.query.status ?? ''));
const type = ref(String(route.query.type ?? ''));
const page = ref(1);

async function load() {
  error.value = '';
  try {
    data.value = await client.bankingOps.cases({ status: status.value, type: type.value, page: page.value, pageSize: 25 });
  } catch (err) {
    error.value = errorMessage(err);
  }
}

watch([status, type], () => {
  page.value = 1;
  load();
});

function go(p: number) {
  page.value = p;
  load();
}

onMounted(load);
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title">Compliance cases</h1>
        <p class="cms-desc">
          KYC, KYB, sanctions screening, transaction monitoring and suspicious-activity reviews. Providers and rules open
          cases; a person decides each one, and nobody can decide a case for a customer they belong to.
        </p>
      </div>
    </div>
    <BankingSandboxNotice />
    <div class="cms-toolbar">
      <select v-model="status" class="form-input cms-select" aria-label="Status">
        <option value="">All statuses</option>
        <option v-for="s in ['open', 'in_review', 'escalated', 'closed']" :key="s" :value="s">{{ bankLabel(s) }}</option>
      </select>
      <select v-model="type" class="form-input cms-select" aria-label="Type">
        <option value="">All types</option>
        <option v-for="s in ['kyc', 'kyb', 'screening', 'monitoring', 'sar_review']" :key="s" :value="s">{{ bankLabel(s) }}</option>
      </select>
    </div>
    <p v-if="error" class="cms-error">{{ error }}</p>
    <section v-else-if="data" class="cms-card">
      <div class="cms-table-wrap">
        <table class="cms-table">
          <thead><tr><th>Case</th><th>Type</th><th>Customer</th><th>Reason</th><th>Severity</th><th>Status</th><th>Opened</th></tr></thead>
          <tbody>
            <tr v-for="k in data.items" :key="k.id">
              <td><NuxtLink :to="`/banking/cases/${k.id}`" class="cms-mono">{{ k.reference }}</NuxtLink></td>
              <td>{{ bankLabel(k.type) }}</td>
              <td><NuxtLink :to="`/banking/customers/${k.customerReference}`">{{ k.customerName }}</NuxtLink></td>
              <td>{{ k.reason }}</td>
              <td><span class="cms-badge" :class="bankBadge(k.severity)">{{ bankLabel(k.severity) }}</span></td>
              <td><span class="cms-badge" :class="bankBadge(k.status)">{{ bankLabel(k.status) }}</span></td>
              <td class="cms-muted">{{ bankDate(k.createdAtUtc) }}</td>
            </tr>
            <tr v-if="!data.items.length"><td colspan="7" class="cms-muted">No cases.</td></tr>
          </tbody>
        </table>
      </div>
      <Pagination :page="data.page" :page-size="data.pageSize" :total-count="data.total" @change="go" />
    </section>
  </div>
</template>
