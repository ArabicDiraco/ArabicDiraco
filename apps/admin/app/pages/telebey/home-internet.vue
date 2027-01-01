<script setup lang="ts">
import { ExternalLink, House, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-vue-next';

useHead({ title: 'Home Internet' });

type AreaStatus = 'open' | 'soon' | 'closed';
type State = 'approved' | 'ordered' | 'waiting' | 'check' | 'refused' | 'ended';
interface Area { id: string; country: string; city: string; name: string; status: AreaStatus; homesMax: number | null; places: number; waiting: number }
interface Asked { country: string; city: string; area: string; homes: number }
interface Home {
  id: string; userEmail: string; userName: string; businessId: string | null; kind: 'apartment' | 'villa' | 'office'; country: string; city: string; area: string; building: string; unit: string;
  state: State; reason: '' | 'area' | 'soon' | 'full' | 'double' | 'person' | 'held' | 'moved' | 'line'; heldUntil: string | null; orderId: string | null; decidedAt: string; createdAt: string;
}
interface Speed { down: number; downUnit: number; up: number; upUnit: number }
interface Overview {
  areas: Area[]; asked: Asked[]; homes: Home[]; rules: { homesPerAccount: number; holdDays: number };
  packages: { id: string; name: string; priceCents: number; dataLabel: string; days: number; speed: Speed | null }[]; countries: string[] | null;
}

const { site, money, ambrUnitLabel, countryName } = useTelebey();
const { data, busy, error, notice, run } = useOverview<Overview>('/api/telebey/homenet/admin');

const STATUS: Record<AreaStatus, { label: string; badge: string; hint: string }> = {
  open: { label: 'Open', badge: 'published', hint: 'The site says yes by itself, as long as there is room.' },
  soon: { label: 'Not yet', badge: 'changed', hint: 'People get in line, and get their yes by themselves once you open it.' },
  closed: { label: 'Never', badge: 'archived', hint: 'The site says no.' },
};
const day = (at: string) => new Date(at).toLocaleDateString(undefined, { dateStyle: 'medium' });
const areaName = (a: { city: string; name?: string; area?: string }) => [a.name ?? a.area, a.city].filter(Boolean).join(', ');
const placeName = (h: Home) => [h.building, h.unit].filter(Boolean).join(', ');
const answer = (h: Home): string => {
  if (h.state === 'approved') return `Yes. We keep the place until ${day(h.heldUntil ?? h.decidedAt)}`;
  if (h.state === 'ordered') return 'Yes, ordered';
  if (h.state === 'waiting') return h.reason === 'full' ? 'In line: the area is full' : h.reason === 'area' ? 'In line: this area isn’t on your list' : 'In line: the area isn’t open yet';
  if (h.state === 'check') return 'Somebody else already has this address';
  if (h.state === 'refused') return h.decidedBy === 'system' ? 'No, HomeNet doesn’t come there' : `No, decided by ${h.decidedBy}`;
  return h.reason === 'held' ? 'Didn’t order in time' : h.reason === 'moved' ? 'Moved to another address' : 'The line ended';
};

// ─── Areas ───
const blank = () => ({ id: '', country: data.value?.countries?.[0] ?? 'AE', city: '', name: '', status: 'open' as AreaStatus, homesMax: '' as number | '' });
const form = ref(blank());
const editing = ref(false);
const removing = ref<Area | null>(null);
const sameAs = ref<Record<string, string>>({});
const keyOf = (a: Asked) => `${a.country}|${a.city}|${a.area}`;
/** The countries where the site sells, and the ones that already have an area. */
const countries = computed(() => [...new Set([...(data.value?.countries ?? ['AE', 'SA', 'QA', 'KW', 'BH', 'OM']), ...(data.value?.areas ?? []).map((a) => a.country), form.value.country])]);
function edit(a?: Area | Asked) {
  if (!a) form.value = blank();
  else if ('id' in a) form.value = { id: a.id, country: a.country, city: a.city, name: a.name, status: a.status, homesMax: a.homesMax ?? '' };
  else form.value = { ...blank(), country: a.country, city: a.city, name: a.area };
  error.value = '';
  editing.value = true;
}
async function saveArea() {
  const f = form.value;
  const body = { action: 'area', ...(f.id ? { id: f.id } : {}), country: f.country, city: f.city, name: f.name, status: f.status, homesMax: f.homesMax === '' ? null : Number(f.homesMax) };
  if (await run(body, `${areaName(f)} is saved.${f.status === 'open' ? ' People in line there get their answer by themselves.' : ''}`)) editing.value = false;
}
const removeArea = () => {
  const area = removing.value;
  removing.value = null;
  if (area) run({ action: 'remove-area', id: area.id }, `${areaName(area)} is off the list.`);
};
const same = (a: Asked) => run({ action: 'same', country: a.country, city: a.city, area: a.area, areaId: sameAs.value[keyOf(a)] }, 'Those addresses now belong to that area.');

// ─── Addresses ───
type Tab = 'all' | 'check' | 'waiting' | 'yes' | 'no';
const tab = ref<Tab>('all');
const search = ref(String(useRoute().query.find ?? ''));
const IN: Record<Tab, State[]> = { all: ['check', 'waiting', 'approved', 'ordered', 'refused', 'ended'], check: ['check'], waiting: ['waiting'], yes: ['approved', 'ordered'], no: ['refused', 'ended'] };
const TABS: [Tab, string][] = [['all', 'All'], ['check', 'To look at'], ['waiting', 'In line'], ['yes', 'Yes'], ['no', 'No, or ended']];
const count = (t: Tab) => (data.value?.homes ?? []).filter((h) => IN[t].includes(h.state)).length;
const LIMIT = 200;
const matching = computed(() => {
  const q = search.value.trim().toLowerCase();
  return (data.value?.homes ?? []).filter(
    (h) => IN[tab.value].includes(h.state) && (!q || [h.id, h.building, h.unit, h.area, h.city, h.userEmail, h.userName, h.orderId].join(' ').toLowerCase().includes(q)),
  );
});
const toCheck = computed(() => (data.value?.homes ?? []).filter((h) => h.state === 'check'));
const refusing = ref<Home | null>(null);
const approve = (h: Home) => run({ action: 'approve', id: h.id }, `${h.userName || h.userEmail} can order for ${placeName(h)} now, and got a message about it.`);
const refuse = () => {
  const h = refusing.value;
  refusing.value = null;
  if (h) run({ action: 'refuse', id: h.id }, `${h.userName || h.userEmail} got a message that HomeNet can’t come to ${placeName(h)}.`);
};

// ─── Rules ───
const rules = ref({ homesPerAccount: 3, holdDays: 14 });
watch(data, (d) => { if (d) rules.value = { homesPerAccount: d.rules.homesPerAccount, holdDays: d.rules.holdDays }; });
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><House :size="22" /> Home Internet</h1>
        <p class="cms-desc">HomeNet on the Telebey website. You say where it works, and the site answers every address by itself: yes, not yet, or no.</p>
      </div>
      <div class="tb-head-actions">
        <a :href="`${site}/homenet`" target="_blank" rel="noopener" class="btn btn-secondary"><ExternalLink :size="15" /> View /homenet</a>
        <button type="button" class="btn btn-secondary" :disabled="busy" @click="run()"><RefreshCw :size="15" /> Refresh</button>
      </div>
    </div>
    <div v-if="error && !editing" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>
    <p v-if="busy && !data" class="cms-muted">Loading…</p>

    <template v-if="data">
      <p v-if="!data.packages.length" class="cms-warning">
        There’s no HomeNet package with a price yet, so nobody can order. Everybody who checks an address gets in line and hears it by itself. <NuxtLink to="/telebey/plans?new=homenet">Make a package</NuxtLink>
      </p>

      <section v-if="toCheck.length" class="cms-card">
        <h2>For you to decide</h2>
        <p class="cms-muted">The site doesn’t decide this by itself, because somebody else already has HomeNet at this address, or a place there.</p>
        <ul class="rows">
          <li v-for="h in toCheck" :key="h.id">
            <span><strong>{{ placeName(h) }}</strong>, {{ areaName(h) }}<br /><span class="cms-muted">{{ h.userName }} {{ h.userEmail }}, asked on {{ day(h.createdAt) }}</span></span>
            <span class="acts">
              <button type="button" class="btn btn-primary btn-sm" :disabled="busy || !data.packages.length" @click="approve(h)">Say yes</button>
              <button type="button" class="btn btn-secondary btn-sm" :disabled="busy" @click="refusing = h">Say no</button>
            </span>
          </li>
        </ul>
      </section>

      <section class="cms-card">
        <div class="top"><h2>Where it works</h2><button type="button" class="btn btn-primary btn-sm" @click="edit()"><Plus :size="14" /> Add an area</button></div>
        <p v-if="!data.areas.length" class="cms-muted">No areas yet. Add the first one, for example Dubai Marina in Dubai.</p>
        <div v-else class="tb-table-wrap">
          <table class="cms-table cms-cards">
            <thead><tr><th>Area</th><th>Country</th><th>HomeNet</th><th>Homes</th><th>In line</th><th><span class="sr-only">Actions</span></th></tr></thead>
            <tbody>
              <tr v-for="a in data.areas" :key="a.id">
                <td><strong>{{ a.name || 'The whole city' }}</strong>, {{ a.city }}</td>
                <td data-label="Country">{{ countryName(a.country) }}</td>
                <td data-label="HomeNet"><span><span class="cms-badge" :class="STATUS[a.status].badge">{{ STATUS[a.status].label }}</span></span></td>
                <td data-label="Homes">{{ a.places }}{{ a.homesMax === null ? '' : ` of ${a.homesMax}` }}</td>
                <td data-label="In line">{{ a.waiting }}</td>
                <td><span class="acts">
                  <button type="button" class="cms-icon-btn" :title="`Change ${areaName(a)}`" :aria-label="`Change ${areaName(a)}`" @click="edit(a)"><Pencil :size="16" /></button>
                  <button type="button" class="cms-icon-btn" :title="`Remove ${areaName(a)}`" :aria-label="`Remove ${areaName(a)}`" :disabled="busy" @click="removing = a"><Trash2 :size="16" /></button>
                </span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section v-if="data.asked.length" class="cms-card">
        <h2>Asked for, but not on your list</h2>
        <p class="cms-muted">The most wanted first. Is it only written differently? Then say which area it is.</p>
        <ul class="rows">
          <li v-for="a in data.asked" :key="keyOf(a)">
            <span><strong>{{ areaName(a) }}</strong>, {{ countryName(a.country) }}<br /><span class="cms-muted">{{ a.homes }} {{ a.homes === 1 ? 'address' : 'addresses' }} in line</span></span>
            <span class="acts">
              <button type="button" class="btn btn-secondary btn-sm" @click="edit(a)">Add this area</button>
              <template v-if="data.areas.length">
                <select v-model="sameAs[keyOf(a)]" class="form-input" :aria-label="`${areaName(a)} is the same as`"><option :value="undefined">Same as…</option><option v-for="x in data.areas" :key="x.id" :value="x.id">{{ areaName(x) }}</option></select>
                <button v-if="sameAs[keyOf(a)]" type="button" class="btn btn-secondary btn-sm" :disabled="busy" @click="same(a)">Put together</button>
              </template>
            </span>
          </li>
        </ul>
      </section>

      <section class="cms-card">
        <div class="top"><h2>Packages</h2><NuxtLink to="/telebey/plans?new=homenet" class="btn btn-secondary btn-sm"><Plus :size="14" /> New package</NuxtLink></div>
        <p v-if="!data.packages.length" class="cms-muted">None yet.</p>
        <ul v-else class="rows">
          <li v-for="p in data.packages" :key="p.id">
            <span><strong>{{ p.name }}</strong><br /><span class="cms-muted">{{ p.dataLabel }}, {{ p.days }} days{{ p.speed ? `, up to ${p.speed.down} ${ambrUnitLabel(p.speed.downUnit)} down and ${p.speed.up} ${ambrUnitLabel(p.speed.upUnit)} up` : ', no speed shown' }}</span></span>
            <strong>{{ money(p.priceCents) }}</strong>
          </li>
        </ul>
        <p class="cms-hint">Change them under <NuxtLink to="/telebey/plans">Mobile Plans</NuxtLink>. The speed comes from the network profile of the package.</p>
      </section>

      <section class="cms-card">
        <h2>Addresses</h2>
        <div class="tabs">
          <button v-for="[key, label] in TABS" :key="key" type="button" :class="['btn btn-sm', tab === key ? 'btn-primary' : 'btn-secondary']" :aria-pressed="tab === key" @click="tab = key">{{ label }} ({{ count(key) }})</button>
        </div>
        <input v-model="search" type="search" class="form-input find" placeholder="Search by address, customer or order" aria-label="Search addresses" />
        <p v-if="!matching.length" class="cms-muted">{{ data.homes.length ? 'Nothing here.' : 'Nobody checked an address yet.' }}</p>
        <div v-else class="tb-table-wrap">
          <table class="cms-table cms-cards">
            <thead><tr><th>Address</th><th>Customer</th><th>What the site said</th><th>Asked on</th><th><span class="sr-only">Actions</span></th></tr></thead>
            <tbody>
              <tr v-for="h in matching.slice(0, LIMIT)" :key="h.id">
                <td><strong>{{ placeName(h) }}</strong><br /><span class="cms-muted">{{ areaName(h) }}</span></td>
                <td data-label="Customer"><span>{{ h.userName }}<br v-if="h.userName" /><span class="cms-muted">{{ h.userEmail }}</span><template v-if="h.businessId"><br /><NuxtLink :to="`/telebey/companies?id=${h.businessId}`">Paid by a company</NuxtLink></template></span></td>
                <td data-label="Answer"><span>{{ answer(h) }}<template v-if="h.orderId"><br /><NuxtLink :to="`/telebey/orders?find=${h.orderId}`">{{ h.orderId }}</NuxtLink></template></span></td>
                <td data-label="Asked on">{{ day(h.createdAt) }}</td>
                <td><span class="acts">
                  <button v-if="h.state !== 'approved' && h.state !== 'ordered'" type="button" class="btn btn-secondary btn-sm" :disabled="busy || !data.packages.length" @click="approve(h)">Say yes</button>
                  <button v-if="['approved', 'waiting', 'check'].includes(h.state)" type="button" class="btn btn-secondary btn-sm" :disabled="busy" @click="refusing = h">Say no</button>
                </span></td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="matching.length > LIMIT" class="cms-muted">Showing the first {{ LIMIT }} of {{ matching.length }}. Search to narrow it down.</p>
      </section>

      <section class="cms-card">
        <h2>What the site goes by</h2>
        <form class="cms-form" @submit.prevent="run({ action: 'rules', ...rules }, 'Saved.')">
          <label class="cms-field w-half"><span class="cms-label">Addresses that one account can have</span><input v-model.number="rules.homesPerAccount" type="number" min="1" max="100" required class="form-input" /></label>
          <label class="cms-field w-half"><span class="cms-label">Days that a place is kept without an order</span><input v-model.number="rules.holdDays" type="number" min="1" max="90" required class="form-input" /></label>
          <div class="w-full"><button type="submit" class="btn btn-secondary" :disabled="busy">Save</button></div>
        </form>
      </section>
    </template>

    <AppModal :open="editing" :title="form.id ? 'Change an area' : 'Add an area'" :busy="busy" @close="editing = false">
      <form id="tb-area-form" class="cms-form" @submit.prevent="saveArea">
        <label class="cms-field w-half"><span class="cms-label">Country</span><select v-model="form.country" class="form-input"><option v-for="c in countries" :key="c" :value="c">{{ countryName(c) }}</option></select></label>
        <label class="cms-field w-half"><span class="cms-label">City <span class="req">*</span></span><input v-model="form.city" required maxlength="60" class="form-input" placeholder="Dubai" /></label>
        <label class="cms-field w-full"><span class="cms-label">Area</span><input v-model="form.name" maxlength="80" class="form-input" placeholder="Dubai Marina" /><span class="cms-hint">Leave it empty for the whole city.</span></label>
        <label class="cms-field w-half">
          <span class="cms-label">Does HomeNet work there?</span>
          <select v-model="form.status" class="form-input"><option value="open">Yes, people can order</option><option value="soon">Not yet, people get in line</option><option value="closed">No, and it won’t</option></select>
          <span class="cms-hint">{{ STATUS[form.status].hint }}</span>
        </label>
        <label class="cms-field w-half"><span class="cms-label">Room for how many homes?</span><input v-model="form.homesMax" type="number" min="0" max="1000000" step="1" class="form-input" /><span class="cms-hint">Empty means no limit. When it’s full, people get in line.</span></label>
      </form>
      <template #footer>
        <span v-if="error" class="cms-field-error" role="alert">{{ error }}</span>
        <button type="button" class="btn btn-secondary" :disabled="busy" @click="editing = false">Cancel</button>
        <button type="submit" form="tb-area-form" class="btn btn-primary" :disabled="busy">Save</button>
      </template>
    </AppModal>
    <ConfirmDialog
      :is-open="!!removing" danger :title="`Take ${removing ? areaName(removing) : ''} off the list?`" message="People who were in line there stay in line, and show under “Asked for, but not on your list”."
      confirm-label="Take it off" @confirm="removeArea" @cancel="removing = null"
    />
    <ConfirmDialog
      :is-open="!!refusing" danger :title="`Say no to ${refusing ? placeName(refusing) : ''}?`" :message="`${refusing?.userName || refusing?.userEmail} gets a message that HomeNet can’t come to this address.`"
      confirm-label="Say no" @confirm="refuse" @cancel="refusing = null"
    />
  </div>
</template>

<style scoped>
.cms-card { margin-bottom: 1rem; }
.cms-warning { margin-bottom: 1rem; }
h2 { font-size: 1rem; font-weight: 600; margin: 0 0 0.5rem; }
a:not(.btn) { text-decoration: underline; text-underline-offset: 3px; }
.tb-head-actions, .tabs, .acts { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.acts { align-items: center; }
.acts .form-input { width: auto; padding-block: 0.3rem; }
.top { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: 0.5rem; }
.top h2 { margin: 0; }
.rows { list-style: none; margin: 0; padding: 0; }
.rows li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.6rem 1rem; padding: 0.7rem 0; border-top: 1px solid var(--border); font-size: 0.875rem; }
.find { margin: 0.75rem 0; }
.tb-table-wrap { overflow-x: auto; }
.cms-table td { white-space: normal; overflow-wrap: anywhere; }
.cms-table .btn, .cms-table .cms-badge { white-space: nowrap; }
@media (min-width: 641px) {
  td .acts { justify-content: flex-end; }
}
</style>
