<script setup lang="ts">
useHead({ title: 'Diraco Pay' });

/** DIRO operations overview: merchants, failures, webhook deliveries, the ledger check, health and paid volume. */
const { call } = useDiracoPayApi();
const { mfaOn, refresh } = useDiroMfa();
const overview = ref<DiroAdminOverview | null>(null);
const health = ref<{ check: string; ok: boolean; detail: string }[]>([]);
const error = ref('');

onMounted(async () => {
  refresh();
  try {
    [overview.value, health.value] = await Promise.all([
      call<DiroAdminOverview>('/api/v1/diro/admin/overview'),
      call<{ check: string; ok: boolean; detail: string }[]>('/api/v1/diro/admin/health'),
    ]);
  } catch (err) {
    error.value = payError(err);
  }
});
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title">Diraco Pay</h1>
        <p class="cms-desc">DIRO payments, providers, webhooks and the ledger; Live Chat and the website's texts (diraco.com, diraco.ae).</p>
      </div>
    </div>
    <PayTabs :mfa-on="mfaOn" needs-mfa />
    <p v-if="error" class="cms-error">{{ error }}</p>

    <template v-if="overview">
      <div class="cms-grid pay-tiles">
        <div class="cms-tile"><span class="cms-muted">Merchants with payments</span><b class="pay-big">{{ overview.merchants }}</b><span class="cms-muted">{{ overview.customers }} payer accounts</span></div>
        <div class="cms-tile"><span class="cms-muted">Failed, last 24 h</span><b class="pay-big">{{ overview.failedLast24h }}</b><span class="cms-muted">{{ overview.disputesOpen }} open disputes</span></div>
        <div class="cms-tile"><span class="cms-muted">Webhook deliveries</span><b class="pay-big">{{ overview.deliveriesPending }} waiting</b><span class="cms-muted">{{ overview.deliveriesDead }} gave up</span></div>
        <div class="cms-tile"><span class="cms-muted">Ledger</span><b class="pay-big">{{ overview.ledgerBalanced ? 'Balanced' : 'Check it' }}</b><span class="cms-muted">Live payments: {{ overview.liveApproved ? 'approved' : 'off' }}</span></div>
      </div>

      <div class="pay-two">
        <section class="cms-card">
          <h2 class="cms-card-title">Health</h2>
          <ul class="pay-list">
            <li v-for="h in health" :key="h.check">
              <span><b>{{ h.check }}</b><span class="cms-muted"> · {{ h.detail }}</span></span>
              <span class="cms-badge" :class="h.ok ? 'published' : 'danger'">{{ h.ok ? 'OK' : 'Problem' }}</span>
            </li>
          </ul>
        </section>
        <section class="cms-card">
          <h2 class="cms-card-title">Volume (paid)</h2>
          <div v-if="overview.volume.length" class="cms-table-wrap">
            <table class="cms-table">
              <thead><tr><th>Currency</th><th class="pay-num">Paid</th><th class="pay-num">Refunded</th><th class="pay-num">Count</th></tr></thead>
              <tbody>
                <tr v-for="v in overview.volume" :key="v.currency">
                  <td>{{ v.currency }}</td><td class="pay-num">{{ diroMoney(v.gross, v.currency) }}</td><td class="pay-num">{{ diroMoney(v.refunded, v.currency) }}</td><td class="pay-num">{{ v.count }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-else class="cms-muted">No paid payments yet.</p>
          <p class="cms-muted pay-small">By status: {{ Object.entries(overview.paymentsByStatus).map(([k, v]) => `${diroStatus(k)} ${v}`).join(' · ') || 'none' }}</p>
        </section>
      </div>
    </template>
  </div>
</template>

<style scoped>
.pay-tiles { grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr)); margin-bottom: 1rem; }
.pay-big { font-size: 1.375rem; font-weight: 700; }
.pay-two { display: grid; grid-template-columns: repeat(auto-fit, minmax(20rem, 1fr)); gap: 1rem; }
.pay-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; font-size: 0.875rem; }
.pay-list li { display: flex; justify-content: space-between; gap: 1rem; align-items: center; }
.pay-num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.pay-small { font-size: 0.8125rem; margin-top: 0.75rem; }
</style>
