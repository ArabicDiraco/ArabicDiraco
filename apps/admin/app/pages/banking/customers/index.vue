<script setup lang="ts">
import type { BankCustomer, BankPage } from '@arabicdiraco/sdk';

useHead({ title: 'Bank customers' });

const client = useArabicDiracoClient();
const route = useRoute();
const router = useRouter();
const data = ref<BankPage<BankCustomer> | null>(null);
const error = ref('');
const search = ref(String(route.query.search ?? ''));
const status = ref(String(route.query.status ?? ''));
const page = ref(Number(route.query.page) || 1);

async function load() {
  error.value = '';
  try {
    data.value = await client.bankingOps.customers({ search: search.value.trim(), status: status.value, page: page.value, pageSize: 25 });
  } catch (err) {
    error.value = errorMessage(err);
  }
}

function apply() {
  page.value = 1;
  router.replace({ query: { search: search.value || undefined, status: status.value || undefined } });
  load();
}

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
        <h1 class="cms-title">Bank customers</h1>
        <p class="cms-desc">Search is recorded in the audit trail. Opening a customer file is recorded too.</p>
      </div>
    </div>
    <BankingSandboxNotice />
    <form class="cms-toolbar" @submit.prevent="apply">
      <input v-model="search" class="form-input" placeholder="Name, email or reference" aria-label="Search customers" />
      <select v-model="status" class="form-input cms-select" aria-label="Status">
        <option value="">All statuses</option>
        <option v-for="s in ['pending', 'active', 'restricted', 'closed']" :key="s" :value="s">{{ bankLabel(s) }}</option>
      </select>
      <button type="submit" class="btn btn-secondary">Search</button>
    </form>
    <p v-if="error" class="cms-error">{{ error }}</p>
    <section v-else-if="data" class="cms-card">
      <div class="cms-table-wrap">
        <table class="cms-table">
          <thead><tr><th>Customer</th><th>Type</th><th>Status</th><th>Verification</th><th>Risk</th><th>Created</th></tr></thead>
          <tbody>
            <tr v-for="c in data.items" :key="c.id">
              <td>
                <NuxtLink :to="`/banking/customers/${c.reference}`">{{ c.displayName }}</NuxtLink>
                <div class="cms-muted cms-mono">{{ c.reference }} · {{ c.email }}</div>
              </td>
              <td>{{ bankLabel(c.type) }}</td>
              <td><span class="cms-badge" :class="bankBadge(c.status)">{{ bankLabel(c.status) }}</span></td>
              <td><span class="cms-badge" :class="bankBadge(c.verificationStatus)">{{ bankLabel(c.verificationStatus) }}</span></td>
              <td><span class="cms-badge" :class="bankBadge(c.riskRating)">{{ bankLabel(c.riskRating) }}</span> <span class="cms-muted">{{ c.riskScore }}</span></td>
              <td class="cms-muted">{{ bankDate(c.createdAtUtc) }}</td>
            </tr>
            <tr v-if="!data.items.length"><td colspan="6" class="cms-muted">No customers match.</td></tr>
          </tbody>
        </table>
      </div>
      <Pagination :page="data.page" :page-size="data.pageSize" :total-count="data.total" @change="go" />
    </section>
  </div>
</template>
