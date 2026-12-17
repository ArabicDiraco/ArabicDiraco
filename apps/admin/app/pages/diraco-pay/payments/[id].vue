<script setup lang="ts">
useHead({ title: 'Diraco Pay payment' });

/** One DIRO payment: its details, its state history, and reading its state back from the provider. */
const { call } = useDiracoPayApi();
const route = useRoute();
const id = computed(() => String(route.params.id));
const x = ref<DiroPayment | null>(null);
const error = ref('');
const notice = ref('');
const busy = ref(false);

async function load() {
  try {
    x.value = await call<DiroPayment>(`/api/v1/diro/admin/payments/${encodeURIComponent(id.value)}`);
  } catch (err) {
    error.value = payError(err);
  }
}

async function reconcile() {
  busy.value = true;
  error.value = '';
  try {
    x.value = await call<DiroPayment>(`/api/v1/diro/admin/payments/${encodeURIComponent(id.value)}/reconcile`, { method: 'POST', body: {} });
    notice.value = `Read back from ${x.value.provider}: ${diroStatus(x.value.status)}.`;
  } catch (err) {
    error.value = payError(err);
  } finally {
    busy.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div><h1 class="cms-title">{{ x?.description ?? 'Payment' }}</h1><p class="cms-desc cms-mono">{{ id }}</p></div>
      <div class="cms-actions"><NuxtLink to="/diraco-pay/payments" class="btn btn-secondary">All payments</NuxtLink></div>
    </div>
    <PayTabs />
    <p v-if="error" class="cms-error">{{ error }}</p>
    <p v-if="notice" class="cms-success">{{ notice }}</p>
    <section v-if="x" class="cms-card">
      <dl class="pay-kv">
        <dt>Status</dt><dd><span class="cms-badge" :class="diroBadge(x.status)">{{ diroStatus(x.status) }}</span></dd>
        <dt>Amount</dt><dd>{{ x.amountDisplay }}</dd>
        <dt>Merchant</dt><dd>{{ x.merchantName }}</dd>
        <dt>Provider</dt><dd>{{ x.provider }} <span class="cms-mono">{{ x.providerPaymentId ?? '' }}</span></dd>
        <dt>Mode</dt><dd>{{ x.mode }}</dd>
        <dt>Made</dt><dd>{{ payDate(x.createdAt) }}</dd>
      </dl>
      <button type="button" class="btn btn-secondary btn-sm" :disabled="busy" @click="reconcile">Read back from {{ x.provider }}</button>
      <template v-if="x.history?.length">
        <h3 class="cms-section-title">History</h3>
        <ol class="pay-hist">
          <li v-for="(h, i) in x.history" :key="i"><b>{{ h.from }} → {{ h.to }}</b> <span class="cms-muted">{{ h.source }}{{ h.providerStatus ? ` (${h.providerStatus})` : '' }} · {{ payDate(h.at) }}</span></li>
        </ol>
      </template>
    </section>
  </div>
</template>

<style scoped>
.pay-kv { display: grid; grid-template-columns: max-content 1fr; gap: 0.5rem 1.5rem; margin: 0 0 1rem; font-size: 0.875rem; }
.pay-kv dt { color: var(--muted-foreground); }
.pay-kv dd { margin: 0; }
.pay-hist { padding-left: 1.25rem; font-size: 0.875rem; display: grid; gap: 0.35rem; }
</style>
