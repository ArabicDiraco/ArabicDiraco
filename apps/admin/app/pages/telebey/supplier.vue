<script setup lang="ts">
import { Plug, RefreshCw } from 'lucide-vue-next';

useHead({ title: 'Telebey eSIM Suppliers' });

const ADDRESS = '/api/telebey/supplier';
const { data, busy, error, notice, run } = useOverview<SupplierState>(ADDRESS);
const { problem } = useTelebey();

const count = (n: number) => `${n.toLocaleString()} ${n === 1 ? 'line' : 'lines'}`;

// ─── Zetexa and Firsty ───
const setting = ref('');
const account = computed(() => data.value?.accounts.find((a) => a.id === setting.value) ?? null);
function saved(state: SupplierState, done: string) {
  data.value = state;
  setting.value = '';
  error.value = '';
  notice.value = done;
}
async function change(id: string, body: Record<string, unknown>, done: string) {
  busy.value = true;
  error.value = notice.value = '';
  try {
    saved(await $fetch<SupplierState>(`${ADDRESS}/${id}`, { method: 'PUT', body }), done);
  } catch (e) {
    error.value = problem(e);
  } finally {
    busy.value = false;
  }
}

// ─── What every plan is bought as ───
const picking = ref<{ plan: string; seller: string } | null>(null);
const pickedPlan = computed(() => data.value?.plans.find((p) => p.id === picking.value?.plan) ?? null);
const pickedSeller = computed(() => data.value?.sellers.find((s) => s.id === picking.value?.seller) ?? null);
const trouble = ref('');
function pick(plan: string, seller: string) {
  trouble.value = '';
  picking.value = { plan, seller };
}
async function changePlan(body: Record<string, unknown>, done: string) {
  busy.value = true;
  trouble.value = '';
  try {
    await $fetch(`/api/telebey/plans/${picking.value!.plan}`, { method: 'PATCH', body });
    if (!(await run(undefined, done))) return;
    const now = pickedPlan.value?.sellers.find((c) => c.supplier === picking.value?.seller);
    // What it costs still has to be filled in, so the window stays.
    if (!('supplierCodes' in body) || !now || !isPackage(now) || now.saysCost || now.costCents !== null) picking.value = null;
  } catch (e) {
    trouble.value = problem(e);
  } finally {
    busy.value = false;
  }
}

// ─── It goes on by itself ───
const going = computed(() => !!data.value && (data.value.syncing || data.value.accounts.some((a) => a.packages.reading)));
let timer: ReturnType<typeof setTimeout> | undefined;
watch(going, (now) => {
  clearTimeout(timer);
  if (!now) return;
  const look = async () => {
    // Quietly: nobody asked for this, and somebody may be reading.
    if (!busy.value) data.value = await $fetch<SupplierState>(ADDRESS).catch(() => data.value);
    if (going.value) timer = setTimeout(look, 3000);
  };
  timer = setTimeout(look, 1500);
}, { flush: 'post' });
onBeforeUnmount(() => clearTimeout(timer));

// ─── Everybody else ───
const others = computed(() => (data.value?.providers ?? []).filter((p) => !data.value!.accounts.some((a) => a.id === p.id)));
/** Lines at a supplier that we don't buy from any more, and that isn't one of the cards. */
const earlier = computed(() => (data.value?.lines ?? []).filter((l) => l.lines && !l.sells && !data.value!.accounts.some((a) => l.id === a.id || (a.left && l.id === `${a.id}-live`)) && !l.id.endsWith('-test')));
const linesAt = (id: string) => data.value?.lines.find((l) => l.id === id)?.lines ?? 0;

// ─── What was asked ───
const onlyFailed = ref(false);
// These come round again by themselves. Everything else needs a person, or is tried again for two days.
const needsPerson = (l: SupplierStep) => !l.ok && !l.handled && !['usage', 'limit', 'coverage', 'plans', 'wallet', 'reports', 'webhook'].includes(l.action);
const rows = computed(() => (data.value?.log ?? []).filter((l) => !onlyFailed.value || !l.ok));
const result = (l: SupplierStep) => (l.ok ? 'Done' : l.workedLater ? 'Failed, worked later' : l.handled ? 'Failed, done by hand' : 'Failed');
const badge = (l: SupplierStep) => (l.ok || l.workedLater ? 'published' : l.handled ? 'archived' : 'danger');
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><Plug :size="22" /> eSIM Suppliers</h1>
        <p class="cms-desc">Where your eSIMs come from. Fill in the keys once, and Telebey does the rest: it finds the right package for every plan, orders the eSIM when somebody pays, and looks after every line.</p>
      </div>
      <button v-if="data?.lines.some((l) => !l.problem)" type="button" class="btn btn-primary" :disabled="busy || data.syncing" @click="run({ action: 'sync' }, 'Every line is checked.')"><RefreshCw :size="15" /> {{ data.syncing ? 'Checking…' : 'Check all lines now' }}</button>
    </div>
    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>

    <template v-if="data">
      <div v-if="!data.name" class="cms-warning"><span>
        Nobody is connected yet.
        Until then a paid order waits, or you import SIMs and switch them on yourself, under <NuxtLink to="/telebey/sims">SIMs</NuxtLink>.
      </span></div>

      <div class="two">
        <TelebeySupplierCard
          v-for="a in data.accounts" :key="a.id" :account="a" :several="data.sellers.length > 1" :busy="busy"
          @settings="setting = a.id" @change="(body, done) => change(a.id, body, done)"
        />
        <section v-for="s in data.onServer" :key="s.id" class="cms-card" :aria-label="s.name">
          <h2>{{ s.name }} <span v-if="!s.problem" class="cms-badge published">You buy here</span> <span v-if="s.unproven" class="cms-badge changed">Not proven</span></h2>
          <div v-if="s.problem" class="cms-error">{{ s.problem }}</div>
          <div v-if="s.unproven" class="cms-warning">{{ s.basis }}</div>
          <dl class="cms-meta">
            <dt>Keys</dt><dd>Only on the server, where SUPPLIER says that you buy here</dd>
            <dt>Customers</dt><dd>{{ linesAt(s.id) ? `${count(linesAt(s.id))} in use` : 'No lines in use' }}</dd>
            <dt>Reports</dt><dd>{{ s.reports ? `Checked with ${s.reportsKey}` : `Refused until ${s.reportsKey} is set on the server` }}</dd>
          </dl>
        </section>
      </div>
      <p v-if="data.name" class="cms-muted">
        Every line is checked every {{ data.everyMinutes }} minutes.
        {{ data.lastSync ? `Last time ${moment(data.lastSync.at)}: ${data.lastSync.checked.toLocaleString()} checked${data.lastSync.failed ? `, and ${data.lastSync.failed.toLocaleString()} didn’t work` : ''}.` : 'That hasn’t happened yet since the server started.' }}
        {{ data.countries ? `What you can buy works in ${data.countries.toLocaleString()} ${data.countries === 1 ? 'country' : 'countries'}.` : data.accounts.some((a) => a.packages.reading) ? '' : 'Nobody says where these SIMs work, so check yourself that they work in every country on the site.' }}
      </p>
      <div v-for="l in earlier" :key="l.id" :class="l.problem ? 'cms-error' : 'cms-warning'">
        {{ count(l.lines) }} of customers {{ l.lines === 1 ? 'is' : 'are' }} still at {{ l.name }}.
        {{ l.problem ? `Nobody can check or block them there. ${l.problem}` : 'They are checked and blocked there. Leave its keys on the server until the last one ends.' }}
      </div>

      <TelebeySupplierPlans v-if="data.sellers.length" :state="data" :busy="busy" @pick="pick" @choice="(how) => run({ action: 'choice', choice: how }, how === 'cheapest' ? 'The cheapest gets the order from now on.' : `${data!.sellers[0]!.name} gets the order from now on.`)" />

      <section class="cms-card">
        <h2>What was asked</h2>
        <p class="cms-muted">A step that fails is tried again with every check, for two days. After that somebody has to do it at the supplier.</p>
        <label class="cms-check-row"><input v-model="onlyFailed" type="checkbox" /> Only what failed</label>
        <p v-if="!rows.length" class="cms-muted">Nothing yet.</p>
        <div v-else class="scroll">
          <table class="cms-table cms-cards">
            <thead><tr><th>What</th><th>For</th><th>When</th><th>Result</th><th><span class="sr-only">Actions</span></th></tr></thead>
            <tbody>
              <tr v-for="l in rows" :key="l.id">
                <td><strong>{{ l.action }}</strong><template v-if="l.message"><br />{{ l.message }}</template></td>
                <td data-label="For"><span><span class="cms-mono">{{ l.target || '—' }}</span><template v-if="l.supplier"><br /><span class="cms-muted">{{ l.supplier }}</span></template></span></td>
                <td data-label="When">{{ moment(l.createdAt) }}</td>
                <td data-label="Result"><span><span :class="['cms-badge', badge(l)]">{{ result(l) }}</span><br /><span class="cms-muted">{{ l.tries > 1 ? `${l.tries} times, ` : '' }}{{ l.ms }} ms</span></span></td>
                <td>
                  <div v-if="needsPerson(l)" class="todo">
                    <span v-if="l.unclear" class="cms-muted">Look at {{ l.supplier || 'the supplier' }} whether it was bought.</span>
                    <button v-if="l.unclear" type="button" class="btn btn-secondary btn-sm" :disabled="busy" @click="run({ action: 'again', id: l.id }, 'It is bought again now.')">It wasn’t, so buy it again</button>
                    <button type="button" class="btn btn-secondary btn-sm" :disabled="busy" @click="run({ action: 'handled', id: l.id })">I did this by hand</button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="cms-card">
        <h2>“{{ data.spn.customSpn }}” as the name of the network <span :class="['cms-badge', data.spn.verified ? 'published' : 'changed']">{{ data.spn.verified ? 'Tested' : 'Not tested' }}</span></h2>
        <p>{{ data.spn.notice }}</p>
        <p v-if="!data.spn.verified" class="cms-muted">Put a real eSIM in a phone in {{ data.spn.testCity }} and look at the name on {{ data.spn.requiredCarriers.join(' and on ') }}. Only then set TELEBEY_SPN_VERIFIED=true. Zetexa and Firsty arrange your own name with their sales team. Telnyx sells eSIMs with your own name on them: that is TELNYX_SPN.</p>
      </section>

      <details class="cms-card">
        <summary>Other suppliers</summary>
        <p>These are set on the server, with SUPPLIER and their keys. More than one is possible, with a comma between them.</p>
        <div class="scroll">
          <table class="cms-table cms-cards">
            <thead><tr><th>Supplier</th><th>SUPPLIER</th><th>State</th><th>Settings on the server</th></tr></thead>
            <tbody>
              <tr v-for="p in others" :key="p.id">
                <td><strong>{{ p.label }}</strong><br /><span class="cms-muted">{{ p.basis }}</span></td>
                <td data-label="SUPPLIER"><span class="cms-mono">{{ p.id }}</span></td>
                <td data-label="State"><span class="badges">
                  <span :class="['cms-badge', p.active ? 'published' : 'archived']">{{ p.active ? 'You buy here' : p.configured ? 'Keys are set' : 'No keys' }}</span>
                  <span v-if="!p.proven" class="cms-badge changed">Not proven</span>
                  <span v-if="linesAt(p.id)" class="cms-badge">{{ count(linesAt(p.id)) }}</span>
                </span></td>
                <td data-label="Settings"><span class="cms-mono cms-muted">{{ p.envKeys.slice(1).join(', ') }}</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </details>
    </template>
    <p v-else-if="busy" class="cms-muted">Loading…</p>

    <TelebeySupplierSettings :account="account" @close="setting = ''" @saved="saved" />
    <TelebeyPackagePicker :plan="pickedPlan" :seller="pickedSeller" :busy="busy" :trouble="trouble" @close="picking = null" @change="changePlan" />
  </div>
</template>

<style scoped>
h2 { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; font-size: 1rem; font-weight: 600; margin: 0; }
p { margin: 0; font-size: 0.875rem; }
.cms-desc { font-size: inherit; }
.cms-warning a { font-weight: 600; text-decoration: underline; }
.cms-meta { margin: 0; font-size: 0.875rem; }
.cms-meta dd { margin: 0; }
.two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr)); gap: 1.25rem; }
.scroll { overflow-x: auto; }
.badges { display: flex; flex-wrap: wrap; gap: 0.25rem; }
.cms-table td { white-space: normal; overflow-wrap: anywhere; vertical-align: top; }
.cms-table .btn, .cms-table .cms-badge { white-space: nowrap; }
.todo { display: flex; flex-direction: column; align-items: flex-start; gap: 0.375rem; }
summary { font-size: 1rem; font-weight: 600; cursor: pointer; }
details:not([open]) { gap: 0; }
@media (min-width: 641px) {
  .cms-table td:first-child { min-width: 17rem; }
}
</style>
