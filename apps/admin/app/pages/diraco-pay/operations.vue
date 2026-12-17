<script setup lang="ts">
useHead({ title: 'Diraco Pay operations' });

/** Disputes, what the providers told DIRO (provider events) and the webhooks DIRO sends to merchants, with retry. */
interface Dispute { id: string; paymentId: string; merchantName: string; provider: string; providerDisputeId: string; status: string; reason: string | null; amount: number; currency: string; createdAt: string }
interface ProviderEvent { provider: string; eventId: string; type: string; objectId: string | null; outcome: string; detail: string | null; at: string }

const { call } = useDiracoPayApi();
const { mfaOn, code, refresh } = useDiroMfa();
const disputes = ref<Dispute[]>([]);
const events = ref<DiroPage<ProviderEvent> | null>(null);
const deliveries = ref<DiroPage<DiroDelivery> | null>(null);
const outcome = ref('');
const delivery = ref('');
const error = ref('');
const notice = ref('');

async function load() {
  error.value = '';
  try {
    const [d, e, w] = await Promise.all([
      call<Dispute[]>('/api/v1/diro/admin/disputes'),
      call<DiroPage<ProviderEvent>>(`/api/v1/diro/admin/provider-events${outcome.value ? `?outcome=${outcome.value}` : ''}`),
      call<DiroPage<DiroDelivery>>(`/api/v1/diro/admin/webhook-deliveries${delivery.value ? `?status=${delivery.value}` : ''}`),
    ]);
    disputes.value = d; events.value = e; deliveries.value = w;
  } catch (err) {
    error.value = payError(err);
  }
}

async function retry(id: string) {
  error.value = ''; notice.value = '';
  try {
    await call(`/api/v1/diro/admin/webhook-deliveries/${encodeURIComponent(id)}/retry`, { method: 'POST', body: {}, mfa: code.value.trim() });
    notice.value = 'Delivery queued again.';
    await load();
  } catch (err) {
    error.value = payError(err);
  }
}

watch([outcome, delivery], load);
onMounted(() => { refresh(); load(); });
</script>

<template>
  <div class="cms-page">
    <div class="cms-head"><div><h1 class="cms-title">Operations</h1><p class="cms-desc">Disputes, provider events and webhook deliveries.</p></div></div>
    <PayTabs :mfa-on="mfaOn" needs-mfa />
    <p v-if="error" class="cms-error">{{ error }}</p>
    <p v-if="notice" class="cms-success">{{ notice }}</p>

    <section class="cms-card">
      <h2 class="cms-card-title">Disputes</h2>
      <div v-if="disputes.length" class="cms-table-wrap"><table class="cms-table">
        <thead><tr><th>Opened</th><th>Merchant</th><th>Payment</th><th>Status</th><th class="pay-num">Amount</th></tr></thead>
        <tbody><tr v-for="d in disputes" :key="d.id">
          <td class="cms-muted">{{ payDate(d.createdAt) }}</td><td>{{ d.merchantName }}</td>
          <td><NuxtLink :to="`/diraco-pay/payments/${encodeURIComponent(d.paymentId)}`" class="cms-mono">{{ d.paymentId }}</NuxtLink><div class="cms-muted">{{ d.provider }} {{ d.providerDisputeId }}</div></td>
          <td><span class="cms-badge" :class="diroBadge(d.status)">{{ diroStatus(d.status) }}</span><div v-if="d.reason" class="cms-muted">{{ d.reason }}</div></td>
          <td class="pay-num">{{ diroMoney(d.amount, d.currency) }}</td>
        </tr></tbody>
      </table></div>
      <p v-else class="cms-muted">No disputes.</p>
    </section>

    <section class="cms-card">
      <div class="pay-top"><h2 class="cms-card-title">Provider events</h2>
        <select v-model="outcome" class="form-input pay-sel" aria-label="Outcome"><option value="">All</option><option v-for="o in ['applied', 'duplicate', 'rejected', 'ignored']" :key="o" :value="o">{{ diroStatus(o) }}</option></select></div>
      <div v-if="events?.items.length" class="cms-table-wrap"><table class="cms-table">
        <thead><tr><th>At</th><th>Provider</th><th>Event</th><th>Outcome</th></tr></thead>
        <tbody><tr v-for="e in events.items" :key="e.provider + e.eventId">
          <td class="cms-muted">{{ payDate(e.at) }}</td><td>{{ e.provider }}</td>
          <td><code>{{ e.type }}</code><div class="cms-muted cms-mono">{{ e.objectId ?? '' }} · {{ e.eventId }}</div></td>
          <td><span class="cms-badge" :class="diroBadge(e.outcome)">{{ diroStatus(e.outcome) }}</span><div v-if="e.detail" class="cms-muted">{{ e.detail }}</div></td>
        </tr></tbody>
      </table></div>
      <p v-else class="cms-muted">No provider events.</p>
    </section>

    <section class="cms-card">
      <div class="pay-top"><h2 class="cms-card-title">Webhook deliveries</h2>
        <select v-model="delivery" class="form-input pay-sel" aria-label="Status"><option value="">All</option><option v-for="s in ['pending', 'failed', 'dead', 'delivered']" :key="s" :value="s">{{ diroStatus(s) }}</option></select></div>
      <label v-if="mfaOn" class="pay-code">Authenticator code for retries <input v-model="code" class="form-input" inputmode="numeric" maxlength="6" placeholder="123456" /></label>
      <div v-if="deliveries?.items.length" class="cms-table-wrap"><table class="cms-table">
        <thead><tr><th>Event</th><th>Endpoint</th><th>Status</th><th>Tries</th><th></th></tr></thead>
        <tbody><tr v-for="d in deliveries.items" :key="d.id">
          <td><code>{{ d.eventType }}</code><div class="cms-muted">{{ payDate(d.createdAt) }}</div></td>
          <td class="pay-url">{{ d.url }}</td>
          <td><span class="cms-badge" :class="diroBadge(d.status)">{{ diroStatus(d.status) }}</span><div v-if="d.lastError" class="cms-muted">{{ d.lastError }}</div></td>
          <td>{{ d.attempts }}</td>
          <td class="pay-num"><button v-if="d.status !== 'delivered'" type="button" class="btn btn-ghost btn-sm" @click="retry(d.id)">Retry</button></td>
        </tr></tbody>
      </table></div>
      <p v-else class="cms-muted">No deliveries.</p>
    </section>
  </div>
</template>

<style scoped>
.pay-top { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 0.75rem; }
.pay-sel { max-width: 11rem; }
.pay-code { display: flex; align-items: center; gap: 0.75rem; font-size: 0.875rem; font-weight: 600; margin-bottom: 0.75rem; }
.pay-code .form-input { max-width: 9rem; }
.pay-num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.pay-url { max-width: 18rem; overflow-wrap: anywhere; font-size: 0.8125rem; }
</style>
