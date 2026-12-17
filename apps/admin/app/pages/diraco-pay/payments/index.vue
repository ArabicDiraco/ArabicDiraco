<script setup lang="ts">
useHead({ title: 'Diraco Pay payments' });

/** Every DIRO payment, filtered by status, provider, mode or a search. */
const { call } = useDiracoPayApi();
const route = useRoute();
const router = useRouter();
const payments = ref<DiroPage<DiroPayment> | null>(null);
const error = ref('');
const f = reactive({ q: String(route.query.q ?? ''), status: String(route.query.status ?? ''), provider: String(route.query.provider ?? ''), mode: String(route.query.mode ?? '') });
const page = ref(1);
const STATUSES = ['pending', 'processing', 'authorized', 'paid', 'failed', 'cancelled', 'expired', 'partially_refunded', 'refunded', 'disputed'];

async function load() {
  error.value = '';
  const p = new URLSearchParams({ page: String(page.value), pageSize: '25' });
  if (f.q) p.set('search', f.q);
  for (const k of ['status', 'provider', 'mode'] as const) if (f[k]) p.set(k, f[k]);
  try {
    payments.value = await call<DiroPage<DiroPayment>>(`/api/v1/diro/admin/payments?${p}`);
  } catch (err) {
    error.value = payError(err);
  }
}

function filter() {
  page.value = 1;
  router.replace({ query: Object.fromEntries(Object.entries(f).filter(([, v]) => v)) });
  load();
}

onMounted(load);
</script>

<template>
  <div class="cms-page">
    <div class="cms-head"><div><h1 class="cms-title">Payments</h1><p class="cms-desc">Payments made through DIRO's providers, with their history.</p></div></div>
    <PayTabs />
    <p v-if="error" class="cms-error">{{ error }}</p>
    <section class="cms-card">
      <form class="cms-toolbar" @submit.prevent="filter">
        <input v-model="f.q" class="form-input" placeholder="Payment id, reference or description" aria-label="Search" />
        <select v-model="f.status" class="form-input" aria-label="Status"><option value="">Any status</option><option v-for="s in STATUSES" :key="s" :value="s">{{ diroStatus(s) }}</option></select>
        <select v-model="f.provider" class="form-input" aria-label="Provider"><option value="">Any provider</option><option>mollie</option><option>stripe</option></select>
        <select v-model="f.mode" class="form-input" aria-label="Mode"><option value="">Test and live</option><option>test</option><option>live</option></select>
        <button type="submit" class="btn btn-secondary btn-sm">Filter</button>
      </form>
      <div v-if="payments" class="cms-table-wrap">
        <table class="cms-table">
          <thead><tr><th>Made</th><th>Merchant</th><th>Payment</th><th>Status</th><th class="pay-num">Amount</th></tr></thead>
          <tbody>
            <tr v-for="x in payments.items" :key="x.id">
              <td class="cms-muted">{{ payDate(x.createdAt) }}</td>
              <td>{{ x.merchantName }}<div class="cms-muted">{{ x.mode }}</div></td>
              <td><NuxtLink :to="`/diraco-pay/payments/${encodeURIComponent(x.id)}`" class="cms-mono">{{ x.id }}</NuxtLink><div class="cms-muted">{{ x.method ?? x.provider }} · {{ x.description }}</div></td>
              <td><span class="cms-badge" :class="diroBadge(x.status)">{{ diroStatus(x.status) }}</span></td>
              <td class="pay-num">{{ x.amountDisplay }}</td>
            </tr>
            <tr v-if="!payments.items.length"><td colspan="5" class="cms-muted">No payments.</td></tr>
          </tbody>
        </table>
        <Pagination :page="payments.page" :page-size="payments.pageSize" :total-count="payments.total" @change="(p: number) => { page = p; load(); }" />
      </div>
    </section>
  </div>
</template>

<style scoped>
.pay-num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
</style>
