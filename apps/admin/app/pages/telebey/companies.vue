<script setup lang="ts">
import { Building2, Check, ExternalLink, Minus, RefreshCw } from 'lucide-vue-next';

useHead({ title: 'Companies' });

type State = 'approved' | 'check' | 'refused' | 'stopped' | 'closed';
interface Company {
  id: string; name: string; country: string; registration: string; tax: string; address: string; city: string; domain: string; state: State; reason: '' | 'double' | 'person';
  maxByHand: number | null; note: string; decidedBy: string; decidedAt: string; createdAt: string; checks: { what: 'email' | 'number' | 'tax' | 'double' | 'domain'; ok: boolean }[];
  max: number; used: number; people: number; owners: { email: string; name: string }[]; twins: { id: string; name: string }[];
}
interface Overview { rules: { businessLines: number; businessLinesFree: number }; items: Company[] }

const { site, countryName } = useTelebey();
const route = useRoute();
const { data, busy, error, notice, run } = useOverview<Overview>('/api/telebey/companies/admin');

const STATE: Record<State, { label: string; badge: string }> = {
  approved: { label: 'Open', badge: 'published' },
  check: { label: 'To look at', badge: 'changed' },
  stopped: { label: 'Stopped', badge: 'danger' },
  refused: { label: 'Refused', badge: 'archived' },
  closed: { label: 'Closed by the owner', badge: 'archived' },
};
const day = (at: string) => new Date(at).toLocaleDateString(undefined, { dateStyle: 'medium' });
const who = (c: Company) => (c.decidedBy === 'system' ? 'the site' : c.decidedBy);
const CHECK: Record<Company['checks'][number]['what'], (c: Company, ok: boolean) => string> = {
  email: () => 'The owner confirmed their email address with a code.',
  number: () => 'The licence number has the form of a real one.',
  tax: () => 'The tax number has the right form.',
  double: (c, ok) => (ok ? 'No other company here has this licence number.' : `This licence number is here already${c.twins.length ? `: ${c.twins.map((t) => t.name).join(', ')}` : ''}.`),
  domain: (c, ok) => (ok ? `The owner has an email address of the company: ${c.domain}.` : 'No confirmed address of their own domain, so they start with fewer lines.'),
};

type Tab = 'all' | State;
const tab = ref<Tab>('all');
const search = ref('');
const count = (t: Tab) => (data.value?.items ?? []).filter((c) => t === 'all' || c.state === t).length;
const tabs = computed(() => (['all', 'check', 'approved', 'stopped', 'refused', 'closed'] as Tab[]).filter((t) => t === 'all' || t === tab.value || count(t) > 0));
const matching = computed(() => {
  const q = search.value.trim().toLowerCase();
  return (data.value?.items ?? []).filter(
    (c) => (tab.value === 'all' || c.state === tab.value) && (!q || [c.name, c.registration, c.tax, c.city, c.id, ...c.owners.flatMap((o) => [o.email, o.name])].join(' ').toLowerCase().includes(q)),
  );
});
const toCheck = computed(() => (data.value?.items ?? []).filter((c) => c.state === 'check'));

// One company
const openId = ref('');
const company = computed(() => data.value?.items.find((c) => c.id === openId.value) ?? null);
const form = ref({ maxByHand: '' as number | '', note: '', email: '' });
function show(c: Company) {
  openId.value = c.id;
  form.value = { maxByHand: c.maxByHand ?? '', note: c.note, email: '' };
  error.value = '';
}
const wanted = String(route.query.id ?? '');
const once = watch(data, (d) => {
  const c = d?.items.find((x) => x.id === wanted);
  if (c) show(c);
  if (d) once();
});
const save = async () => {
  const f = form.value;
  if (company.value && (await run({ action: 'save', id: company.value.id, maxByHand: f.maxByHand === '' ? null : Number(f.maxByHand), note: f.note }, `${company.value.name} is saved.`))) openId.value = '';
};
const owner = async () => {
  const c = company.value;
  if (c && (await run({ action: 'owner', id: c.id, email: form.value.email }, `${form.value.email} is an owner of ${c.name} now, and got a message about it.`))) form.value.email = '';
};
const ACTS = {
  approve: { ask: 'Open the account of', text: 'They can order lines right away, and get a message about it.', button: 'Open the account', done: 'is open' },
  refuse: { ask: 'Refuse', text: 'They can’t order, and get a message about it.', button: 'Refuse', done: 'is refused' },
  stop: { ask: 'Stop', text: 'They can’t order or renew any more, and get a message about it. The lines they have keep working until they end.', button: 'Stop the account', done: 'is stopped' },
} as const;
const asking = ref<{ company: Company; action: keyof typeof ACTS } | null>(null);
const act = () => {
  const a = asking.value;
  asking.value = null;
  if (a) run({ action: a.action, id: a.company.id }, `${a.company.name} ${ACTS[a.action].done}.`);
};

const rules = ref({ businessLines: 50, businessLinesFree: 5 });
watch(data, (d) => { if (d) rules.value = { businessLines: d.rules.businessLines, businessLinesFree: d.rules.businessLinesFree }; });
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><Building2 :size="22" /> Companies</h1>
        <p class="cms-desc">Companies open their own account on the Telebey website, and order and pay the lines of their team there. The site checks them and opens the account by itself.</p>
      </div>
      <div class="tb-head-actions">
        <a :href="`${site}/business`" target="_blank" rel="noopener" class="btn btn-secondary"><ExternalLink :size="15" /> View /business</a>
        <button type="button" class="btn btn-secondary" :disabled="busy" @click="run()"><RefreshCw :size="15" /> Refresh</button>
      </div>
    </div>
    <div v-if="error && !company" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>
    <p v-if="busy && !data" class="cms-muted">Loading…</p>

    <template v-if="data">
      <section v-if="toCheck.length" class="cms-card">
        <h2>For you to decide</h2>
        <p class="cms-muted">Somebody signed up a company that is here already. Is it the same company with a second owner, or somebody who isn’t from there?</p>
        <ul class="rows">
          <li v-for="c in toCheck" :key="c.id">
            <span><strong>{{ c.name }}</strong>, {{ c.registration }}<br /><span class="cms-muted">{{ c.owners.map((o) => o.email).join(', ') }}. {{ CHECK.double(c, false) }}</span></span>
            <span class="acts">
              <button type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="asking = { company: c, action: 'approve' }">Open the account</button>
              <button type="button" class="btn btn-secondary btn-sm" :disabled="busy" @click="asking = { company: c, action: 'refuse' }">Refuse</button>
              <button type="button" class="btn btn-secondary btn-sm" @click="show(c)">Details</button>
            </span>
          </li>
        </ul>
      </section>

      <section class="cms-card">
        <div class="tabs">
          <button v-for="t in tabs" :key="t" type="button" :class="['btn btn-sm', tab === t ? 'btn-primary' : 'btn-secondary']" :aria-pressed="tab === t" @click="tab = t">{{ t === 'all' ? 'All' : STATE[t].label }} ({{ count(t) }})</button>
        </div>
        <input v-model="search" type="search" class="form-input find" placeholder="Search by name, licence number or owner" aria-label="Search companies" />
        <p v-if="!matching.length" class="cms-muted">{{ data.items.length ? 'Nothing here.' : 'No companies yet.' }}</p>
        <div v-else class="tb-table-wrap">
          <table class="cms-table cms-cards">
            <thead><tr><th>Company</th><th>Owner</th><th>Account</th><th>Lines</th><th>Since</th><th><span class="sr-only">Actions</span></th></tr></thead>
            <tbody>
              <tr v-for="c in matching" :key="c.id">
                <td><strong>{{ c.name }}</strong><br /><span class="cms-muted">{{ c.registration }}, {{ c.city }}</span></td>
                <td data-label="Owner"><div><template v-if="c.owners.length"><div v-for="o in c.owners" :key="o.email">{{ o.name }}<br v-if="o.name" /><span class="cms-muted">{{ o.email }}</span></div></template><span v-else class="cms-badge danger">Nobody</span></div></td>
                <td data-label="Account"><span><span class="cms-badge" :class="STATE[c.state].badge">{{ STATE[c.state].label }}</span></span></td>
                <td data-label="Lines">{{ c.used }} of {{ c.max }}</td>
                <td data-label="Since">{{ day(c.createdAt) }}</td>
                <td class="last"><button type="button" class="btn btn-secondary btn-sm" :aria-label="`Details of ${c.name}`" @click="show(c)">Details</button></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="cms-card">
        <h2>What the site goes by</h2>
        <form class="cms-form" @submit.prevent="run({ action: 'rules', ...rules }, 'Saved.')">
          <label class="cms-field w-half"><span class="cms-label">Lines for a company with an email address of its own domain</span><input v-model.number="rules.businessLines" type="number" min="1" max="10000" required class="form-input" /></label>
          <label class="cms-field w-half"><span class="cms-label">Lines for every other company</span><input v-model.number="rules.businessLinesFree" type="number" min="0" max="10000" required class="form-input" /></label>
          <p class="w-full cms-hint">Everything is paid in advance, so this is the most that a made-up company can buy. The site can only be sure of an email address when it can send email, or when AUTHENTIC checks addresses.</p>
          <div class="w-full"><button type="submit" class="btn btn-secondary" :disabled="busy">Save</button></div>
        </form>
      </section>
    </template>

    <AppModal :open="!!company" size="lg" :title="company?.name ?? ''" :busy="busy" @close="openId = ''">
      <template v-if="company">
        <dl class="cms-meta">
          <dt>Account</dt><dd><span class="cms-badge" :class="STATE[company.state].badge">{{ STATE[company.state].label }}</span> decided by {{ who(company) }} on {{ day(company.decidedAt) }}</dd>
          <dt>Licence number</dt><dd>{{ company.registration }}</dd>
          <dt>Tax number</dt><dd>{{ company.tax || 'None' }}</dd>
          <dt>Address</dt><dd>{{ company.address }}, {{ company.city }}, {{ countryName(company.country) }}</dd>
          <dt>Owner</dt><dd>{{ company.owners.map((o) => [o.name, o.email].filter(Boolean).join(', ')).join('; ') || 'Nobody' }}</dd>
          <dt>People</dt><dd>{{ company.people }}</dd>
          <dt>Lines</dt><dd>{{ company.used }} of {{ company.max }}</dd>
        </dl>
        <h3>What the site looked at</h3>
        <ul class="checks"><li v-for="c in company.checks" :key="c.what"><component :is="c.ok ? Check : Minus" :size="16" :class="c.ok ? 'good' : 'open'" aria-hidden="true" /> {{ CHECK[c.what](company, c.ok) }}</li></ul>
        <p class="cms-hint">The site can’t look in a government register. Want to be sure? Ask them for a copy of their trade licence.</p>
        <form id="tb-company-form" class="cms-form" @submit.prevent="save">
          <label class="cms-field w-half"><span class="cms-label">Most lines for this company</span><input v-model="form.maxByHand" type="number" min="0" max="10000" step="1" class="form-input" /><span class="cms-hint">Empty means the number under “What the site goes by”.</span></label>
          <label class="cms-field w-full"><span class="cms-label">Note, only for administrators</span><textarea v-model="form.note" rows="2" maxlength="1000" class="form-input" /></label>
        </form>
        <form v-if="company.state !== 'closed'" class="cms-form add" @submit.prevent="owner">
          <label class="cms-field w-half"><span class="cms-label">Add an owner</span><input v-model="form.email" type="email" required class="form-input" placeholder="name@company.com" /><span class="cms-hint">For when the only owner is gone. An owner can do everything for the company.</span></label>
          <div class="w-half side"><button type="submit" class="btn btn-secondary" :disabled="busy">Make them an owner</button></div>
        </form>
        <div v-if="company.state !== 'closed'" class="acts more">
          <button v-if="company.state !== 'approved'" type="button" class="btn btn-secondary" :disabled="busy" @click="asking = { company, action: 'approve' }">Open the account</button>
          <button v-if="company.state === 'check'" type="button" class="btn btn-danger" :disabled="busy" @click="asking = { company, action: 'refuse' }">Refuse</button>
          <button v-if="company.state === 'approved'" type="button" class="btn btn-danger" :disabled="busy" @click="asking = { company, action: 'stop' }">Stop the account</button>
        </div>
      </template>
      <template #footer>
        <span v-if="error" class="cms-field-error" role="alert">{{ error }}</span>
        <button type="button" class="btn btn-secondary" :disabled="busy" @click="openId = ''">Close</button>
        <button type="submit" form="tb-company-form" class="btn btn-primary" :disabled="busy">Save</button>
      </template>
    </AppModal>
    <ConfirmDialog
      :is-open="!!asking" :danger="asking?.action !== 'approve'" :title="asking ? `${ACTS[asking.action].ask} ${asking.company.name}?` : ''" :message="asking ? ACTS[asking.action].text : ''"
      :confirm-label="asking ? ACTS[asking.action].button : ''" @confirm="act" @cancel="asking = null"
    />
  </div>
</template>

<style scoped>
.cms-card { margin-bottom: 1rem; }
h2 { font-size: 1rem; font-weight: 600; margin: 0 0 0.5rem; }
h3 { font-size: 0.875rem; font-weight: 600; margin: 1rem 0 0.4rem; }
.tb-head-actions, .tabs, .acts { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.rows, .checks { list-style: none; margin: 0; padding: 0; }
.rows li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.6rem 1rem; padding: 0.7rem 0; border-top: 1px solid var(--border); font-size: 0.875rem; }
.checks { display: grid; gap: 0.35rem; margin-bottom: 0.5rem; font-size: 0.875rem; }
.checks li { display: flex; gap: 0.5rem; align-items: start; }
.checks svg { flex: none; margin-top: 0.15rem; }
.good { color: var(--success); }
.open { color: var(--muted-foreground); }
.find { margin: 0.75rem 0; }
.tb-table-wrap { overflow-x: auto; }
.cms-table td { white-space: normal; overflow-wrap: anywhere; }
.cms-table .btn, .cms-table .cms-badge { white-space: nowrap; }
@media (min-width: 641px) {
  .last { text-align: right; }
}
.cms-form { margin-top: 1rem; }
.side { align-self: center; }
.more { margin-top: 1rem; }
</style>
