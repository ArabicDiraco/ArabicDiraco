<script setup lang="ts">
import { BarChart3, RefreshCw } from 'lucide-vue-next';

useHead({ title: 'Telebey Statistics' });

interface Stats {
  customers: number; activeEsims: number; activeSims: number; soldMb: number; soldUnlimited: number; usedMb: number; revenueCents: number; refundedCents: number;
  months: { month: string; revenueCents: number; usedMb: number }[];
  packages: { name: string; sold: number; cents: number }[];
  countries: { country: string; usedMb: number; lines: number }[];
}

const { problem, money, gb } = useTelebey();
const data = ref<Stats | null>(null);
const loading = ref(true);
const error = ref('');
async function load() {
  loading.value = true;
  try {
    data.value = await $fetch<Stats>('/api/telebey/statistics');
    error.value = '';
  } catch (e) {
    error.value = problem(e);
  } finally {
    loading.value = false;
  }
}
const dollars = (cents: number) => `$${(cents / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
const data1 = (mb: number) => `${gb(mb)} GB`;
const monthName = (month: string, style: Intl.DateTimeFormatOptions) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-GB', { ...style, timeZone: 'UTC' });
const perMonth = (what: 'revenueCents' | 'usedMb') =>
  (data.value?.months ?? []).map((m) => ({ name: monthName(m.month, { month: 'long', year: 'numeric' }), short: monthName(m.month, { month: 'short' }).slice(0, 3), value: m[what] }));
onMounted(load);
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><BarChart3 :size="22" /> Statistics</h1>
        <p class="cms-desc">Counted from paid orders, lines and measured data. Refunds are taken off. Months are in UTC.</p>
      </div>
      <button type="button" class="btn btn-secondary" :disabled="loading" @click="load"><RefreshCw :size="15" /> Refresh</button>
    </div>
    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <p v-if="loading && !data" class="cms-muted">Loading…</p>
    <template v-if="data">
      <div class="tb-kpis">
        <div class="cms-card"><span>Customers</span><strong>{{ data.customers }}</strong></div>
        <div class="cms-card"><span>Active eSIMs</span><strong>{{ data.activeEsims }}</strong><small>and {{ data.activeSims }} SIM cards</small></div>
        <div class="cms-card"><span>Revenue</span><strong>{{ money(data.revenueCents) }}</strong><small v-if="data.refundedCents">after {{ money(data.refundedCents) }} paid back</small></div>
        <div class="cms-card"><span>Data sold</span><strong>{{ data1(data.soldMb) }}</strong><small v-if="data.soldUnlimited">and unlimited plans: {{ data.soldUnlimited }}</small></div>
        <div class="cms-card"><span>Data used</span><strong>{{ data1(data.usedMb) }}</strong><small>as far as it was measured</small></div>
      </div>
      <div class="tb-two">
        <TelebeyTimeBars title="Revenue by month" span="Last 12 months" :items="perMonth('revenueCents')" :format="dollars" />
        <TelebeyTimeBars title="Data used by month" span="Last 12 months" :items="perMonth('usedMb')" :format="data1" />
        <section class="cms-card">
          <h2>Most sold packages</h2>
          <p v-if="!data.packages.length" class="cms-muted">Nothing sold yet.</p>
          <ul><li v-for="p in data.packages" :key="p.name"><span>{{ p.name }}</span><i><b :style="{ width: `${(p.sold / data.packages[0]!.sold) * 100}%` }" /></i><strong>{{ p.sold }}</strong></li></ul>
        </section>
        <section class="cms-card">
          <h2>Countries with the most use</h2>
          <p v-if="!data.countries.length" class="cms-muted">No country known yet. Your supplier has to report it.</p>
          <ul><li v-for="c in data.countries" :key="c.country"><span>{{ c.country }}</span><i><b :style="{ width: `${(c.usedMb / data.countries[0]!.usedMb) * 100}%` }" /></i><strong>{{ data1(c.usedMb) }}</strong></li></ul>
        </section>
      </div>
    </template>
  </div>
</template>

<style scoped>
.tb-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 1rem; margin-bottom: 1rem; }
.tb-kpis .cms-card { display: grid; gap: 0.2rem; align-content: start; }
.tb-kpis span { font-size: 0.82rem; font-weight: 600; color: var(--color-text-muted, #64748b); }
.tb-kpis strong { font-size: 1.6rem; line-height: 1.2; }
.tb-kpis small { color: var(--color-text-muted, #64748b); }
.tb-two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr)); gap: 1rem; }
h2 { margin: 0 0 0.8rem; font-size: 1.05rem; }
ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 0.55rem; }
li { display: grid; grid-template-columns: minmax(6rem, 9rem) 1fr auto; gap: 0.7rem; align-items: center; font-size: 0.88rem; }
li i { height: 12px; }
li b { display: block; height: 100%; min-width: 2px; border-radius: 0 4px 4px 0; background: #1877f2; }
</style>
