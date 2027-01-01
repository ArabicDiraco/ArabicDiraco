<script setup lang="ts">
import { BrickWall, RefreshCw } from 'lucide-vue-next';

useHead({ title: 'Firewall' });

type Reason = 'method' | 'address' | 'tools' | 'other-site' | 'size' | 'body' | 'speed' | 'shut-out';
interface State {
  since: string;
  refused: Record<Reason, number>;
  latest: { at: string; reason: Reason; method: string; path: string; address: string }[];
  sureOfAddresses: boolean | null;
  shutOut: { address: string; why: string; by: 'firewall' | 'admin'; at: string; until: string | null }[];
}

const REASONS: Record<Reason, string> = {
  tools: 'Burglars’ tools', address: 'Crooked address', method: 'Unknown method', 'other-site': 'From another website',
  size: 'Too big', body: 'Something wrong in it', speed: 'Too many at once', 'shut-out': 'Already shut out',
};

const { problem } = useTelebey();
const data = ref<State | null>(null);
const busy = ref(true);
const error = ref('');
const notice = ref('');
const form = ref({ address: '', hours: 24, why: '' });

const when = (at: string) => new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
async function run(job?: () => Promise<string>) {
  busy.value = true;
  error.value = '';
  notice.value = '';
  try {
    notice.value = (await job?.()) ?? '';
    data.value = await $fetch<State>('/api/telebey/firewall');
  } catch (e) {
    error.value = problem(e);
  } finally {
    busy.value = false;
  }
}
const open = (address: string) => run(async () => {
  await $fetch('/api/telebey/firewall', { method: 'POST', body: { action: 'open', address } });
  return `${address} may come in again.`;
});
const shut = () => run(async () => {
  const { address } = form.value;
  await $fetch('/api/telebey/firewall', { method: 'POST', body: { action: 'shut', ...form.value } });
  form.value = { address: '', hours: 24, why: '' };
  return `${address.trim()} is shut out.`;
});
onMounted(() => run());
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><BrickWall :size="22" /> Firewall</h1>
        <p class="cms-desc">What the website refused before anything was opened. An address that keeps trying burglars’ tools is shut out by itself: an hour the first time, then a day, then a week. Customers can always sign in, and an address where an administrator works is left alone.</p>
      </div>
      <button type="button" class="btn btn-secondary" :disabled="busy" @click="run()"><RefreshCw :size="15" /> Refresh</button>
    </div>
    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <p v-if="notice" role="status">{{ notice }}</p>
    <template v-if="data">
      <p v-if="data.sureOfAddresses === false" class="cms-error" role="alert">Visitors can lie about their internet address here, so the website shuts nobody out by itself. Set ADDRESS_HEADER on the server, for example to cf-connecting-ip behind Cloudflare.</p>

      <section class="cms-card">
        <h2>Refused since {{ when(data.since) }}</h2>
        <dl class="counts"><div v-for="(n, reason) in data.refused" :key="reason"><dt>{{ REASONS[reason] }}</dt><dd>{{ n }}</dd></div></dl>
      </section>

      <section class="cms-card">
        <h2>Shut out now</h2>
        <p v-if="!data.shutOut.length" class="cms-muted">Nobody.</p>
        <ul class="rows">
          <li v-for="s in data.shutOut" :key="s.address">
            <span><strong>{{ s.address }}</strong> {{ s.why }}<span class="cms-muted">, {{ s.until ? `until ${when(s.until)}` : 'for good' }}{{ s.by === 'admin' ? ', by an administrator' : '' }}</span></span>
            <button type="button" class="btn btn-secondary btn-sm" :disabled="busy" @click="open(s.address)">Let in</button>
          </li>
        </ul>
        <form class="cms-form shut" @submit.prevent="shut">
          <label class="cms-field"><span class="cms-label">Internet address</span><input v-model="form.address" class="form-input" required maxlength="45" placeholder="203.0.113.7" autocomplete="off" /></label>
          <label class="cms-field"><span class="cms-label">For how long</span>
            <select v-model.number="form.hours" class="form-input"><option :value="1">An hour</option><option :value="24">A day</option><option :value="720">30 days</option><option :value="0">For good</option></select>
          </label>
          <label class="cms-field"><span class="cms-label">Why</span><input v-model="form.why" class="form-input" maxlength="200" /></label>
          <button type="submit" class="btn btn-primary" :disabled="busy">Shut out</button>
        </form>
        <p class="cms-muted">Many phones can share one address, so everybody behind it is shut out. Signed-in customers still get through.</p>
      </section>

      <section class="cms-card">
        <h2>Latest refusals</h2>
        <p v-if="!data.latest.length" class="cms-muted">None yet.</p>
        <div v-else class="tb-table-wrap">
          <table class="cms-table">
            <thead><tr><th>When</th><th>Why</th><th>What</th><th>From</th></tr></thead>
            <tbody>
              <tr v-for="(l, i) in data.latest" :key="i"><td>{{ when(l.at) }}</td><td>{{ REASONS[l.reason] }}</td><td class="mono">{{ l.method }} {{ l.path }}</td><td class="mono">{{ l.address }}</td></tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
    <p v-else-if="busy" class="cms-muted">Loading…</p>
  </div>
</template>

<style scoped>
.cms-card { margin-bottom: 1rem; }
h2 { font-size: 1rem; font-weight: 600; margin-bottom: 0.5rem; }
.counts { display: grid; grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr)); gap: 0.75rem; margin: 0; }
.counts dt { font-size: 0.8125rem; color: var(--muted-foreground); }
.counts dd { margin: 0; font-size: 1.375rem; font-weight: 600; font-variant-numeric: tabular-nums; }
.rows { list-style: none; margin: 0 0 1rem; padding: 0; }
.rows li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem; padding: 0.6rem 0; border-top: 1px solid var(--border); font-size: 0.875rem; }
.shut { align-items: end; margin: 0.75rem 0; }
.tb-table-wrap { overflow-x: auto; }
.mono { font-family: var(--font-mono); font-size: 0.8rem; overflow-wrap: anywhere; }
</style>
