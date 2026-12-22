<script setup lang="ts">
import { Building2, ExternalLink, Pencil, Plus, Star, Trash2 } from 'lucide-vue-next';

useHead({ title: 'HomeNet Properties' });

interface ArabicTexts { title: string; city: string; neighborhood: string; address: string; description: string; amenities: string[] }
interface HomeNetProperty {
  id: string;
  slug: string;
  title: string;
  purpose: 'buy' | 'rent';
  category: 'house' | 'apartment' | 'villa' | 'office' | 'plot';
  price: number;
  pricePeriod: 'total' | 'month' | 'year';
  city: string;
  neighborhood: string;
  address: string;
  bedrooms: number;
  bathrooms: number;
  kitchens: number;
  areaSqft: number;
  yearBuilt: number | null;
  featured: boolean;
  status: 'active' | 'pending' | 'sold' | 'rented';
  description: string;
  amenities: string[];
  images: string[];
  agentId: string | null;
  ownerId?: string | null;
  ar: Partial<ArabicTexts>;
  example?: boolean;
}
interface HomeNetStats { activeProperties: number; forSale: number; forRent: number; totalAgents: number; newLeads: number; portfolioValue: number }

const { site, photo, problem } = useHomeNet();
const route = useRoute();
const properties = ref<HomeNetProperty[]>([]);
const agents = ref<{ id: string; name: string; agency: string }[]>([]);
const stats = ref<HomeNetStats | null>(null);
const loading = ref(true);
const error = ref('');
const notice = ref('');
const filter = reactive({ q: '', purpose: 'all', status: 'all' });

const blank = () => ({
  title: '',
  purpose: 'buy' as HomeNetProperty['purpose'],
  category: 'villa' as HomeNetProperty['category'],
  status: 'active' as HomeNetProperty['status'],
  price: null as number | null,
  pricePeriod: 'year' as HomeNetProperty['pricePeriod'],
  city: 'Dubai',
  neighborhood: '',
  address: '',
  bedrooms: 0,
  bathrooms: 0,
  kitchens: 1,
  areaSqft: 0,
  yearBuilt: null as number | null,
  featured: false,
  description: '',
  amenities: '',
  images: [] as string[],
  agentId: '',
  ar: { title: '', city: '', neighborhood: '', address: '', description: '', amenities: '' },
});
const form = ref(blank());
const editing = ref<HomeNetProperty | null>(null);
const open = ref(false);
const saving = ref(false);
const uploading = ref(false);
const formError = ref('');
const toDelete = ref<HomeNetProperty | null>(null);

async function load() {
  try {
    const [p, a, s] = await Promise.all([
      $fetch<{ items: HomeNetProperty[] }>('/api/homenet/properties', { query: { all: '1' } }),
      $fetch<{ items: { id: string; name: string; agency: string }[] }>('/api/homenet/agents', { query: { all: '1' } }),
      $fetch<HomeNetStats>('/api/homenet/stats'),
    ]);
    properties.value = p.items;
    agents.value = a.items;
    stats.value = s;
    error.value = '';
  } catch (e) {
    error.value = problem(e);
  } finally {
    loading.value = false;
  }
}

// The homes, advisors and articles HomeNet started with are made up.
const examples = ref<string[]>([]);
const askExamples = ref(false);
const removing = ref(false);

async function findExamples() {
  const kinds = ['properties', 'agents', 'news'];
  const lists = await Promise.all(
    kinds.map((kind) => $fetch<{ items: { id: string; example?: boolean }[] }>(`/api/homenet/${kind}`, { query: kind === 'news' ? {} : { all: '1' } })),
  );
  examples.value = lists.flatMap((list, i) => list.items.filter((x) => x.example).map((x) => `${kinds[i]}/${x.id}`));
}
async function removeExamples() {
  askExamples.value = false;
  removing.value = true;
  error.value = '';
  let failed = '';
  for (const path of examples.value) {
    try {
      await $fetch(`/api/homenet/${path}`, { method: 'DELETE' });
    } catch (e) {
      failed = problem(e);
    }
  }
  await Promise.all([load(), findExamples().catch(() => {})]);
  removing.value = false;
  if (failed) error.value = failed;
  else notice.value = 'All examples are removed.';
}
onMounted(() => findExamples().catch(() => {}));

const filtered = computed(() => {
  const q = filter.q.trim().toLowerCase();
  return properties.value.filter(
    (p) =>
      (filter.purpose === 'all' || p.purpose === filter.purpose) &&
      (filter.status === 'all' || p.status === filter.status) &&
      (!q || `${p.title} ${p.city} ${p.neighborhood} ${p.category} ${p.ar.title ?? ''}`.toLowerCase().includes(q)),
  );
});

function startNew() {
  editing.value = null;
  form.value = blank();
  formError.value = '';
  open.value = true;
}
function startEdit(p: HomeNetProperty) {
  editing.value = p;
  const ar = p.ar;
  form.value = {
    title: p.title, purpose: p.purpose, category: p.category, status: p.status, price: p.price,
    pricePeriod: p.pricePeriod === 'total' ? 'year' : p.pricePeriod,
    city: p.city, neighborhood: p.neighborhood, address: p.address,
    bedrooms: p.bedrooms, bathrooms: p.bathrooms, kitchens: p.kitchens, areaSqft: p.areaSqft, yearBuilt: p.yearBuilt,
    featured: p.featured, description: p.description, amenities: p.amenities.join('\n'), images: [...p.images],
    agentId: p.agentId ?? '',
    ar: {
      title: ar.title ?? '', city: ar.city ?? '', neighborhood: ar.neighborhood ?? '', address: ar.address ?? '',
      description: ar.description ?? '', amenities: (ar.amenities ?? []).join('\n'),
    },
  };
  formError.value = '';
  open.value = true;
}
const lines = (text: string) => text.split('\n').map((s) => s.trim()).filter(Boolean);

async function save() {
  saving.value = true;
  formError.value = '';
  const f = form.value;
  const body = {
    ...f,
    amenities: lines(f.amenities),
    agentId: f.agentId || null,
    ar: { ...f.ar, amenities: lines(f.ar.amenities) },
  };
  try {
    if (editing.value) await $fetch(`/api/homenet/properties/${editing.value.id}`, { method: 'PATCH', body });
    else await $fetch('/api/homenet/properties', { method: 'POST', body });
    notice.value = `“${f.title}” is saved.`;
    open.value = false;
    await load();
  } catch (e) {
    formError.value = problem(e);
  } finally {
    saving.value = false;
  }
}

async function change(p: HomeNetProperty, body: Partial<HomeNetProperty>) {
  try {
    await $fetch(`/api/homenet/properties/${p.id}`, { method: 'PATCH', body });
  } catch (e) {
    error.value = problem(e);
    return;
  }
  await load();
}

async function remove() {
  const p = toDelete.value;
  toDelete.value = null;
  if (!p) return;
  try {
    await $fetch(`/api/homenet/properties/${p.id}`, { method: 'DELETE' });
    notice.value = `“${p.title}” is deleted.`;
    await load();
  } catch (e) {
    error.value = problem(e);
  }
}

const price = (p: HomeNetProperty) =>
  `AED ${p.price.toLocaleString('en-US')}${p.pricePeriod === 'total' ? '' : ` / ${p.pricePeriod}`}`;

onMounted(async () => {
  await load();
  if (route.query.new === '1') startNew();
});
watch(() => route.query.new, (value) => value === '1' && startNew());
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><Building2 :size="22" /> HomeNet Properties</h1>
        <p class="cms-desc">Every home on HomeNet, also those placed by members. Changes are live right away.</p>
      </div>
      <div class="cms-actions">
        <a :href="site" target="_blank" rel="noopener" class="btn btn-secondary"><ExternalLink :size="15" /> View HomeNet</a>
        <button type="button" class="btn btn-primary" @click="startNew"><Plus :size="15" /> New property</button>
      </div>
    </div>

    <div v-if="stats" class="hp-stats">
      <div><span>Active listings</span><strong>{{ stats.activeProperties }}</strong></div>
      <div><span>For sale / rent</span><strong>{{ stats.forSale }} / {{ stats.forRent }}</strong></div>
      <div><span>Total value</span><strong>AED {{ (stats.portfolioValue / 1e6).toFixed(1) }}M</strong></div>
      <div><span>Agents</span><strong>{{ stats.totalAgents }}</strong></div>
      <div><span>New leads</span><strong>{{ stats.newLeads }}</strong></div>
    </div>

    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>

    <div v-if="examples.length" class="hp-examples">
      <p>
        <strong>HomeNet still shows {{ examples.length }} examples.</strong>
        These homes, advisors and articles are made up, and the site says so. Remove them once you add real ones.
      </p>
      <button type="button" class="btn btn-secondary" :disabled="removing" @click="askExamples = true"><Trash2 :size="15" /> {{ removing ? 'Removing…' : 'Remove all examples' }}</button>
    </div>

    <div class="cms-toolbar">
      <input v-model="filter.q" class="search-input" type="search" placeholder="Search title or area…" aria-label="Search properties" />
      <select v-model="filter.purpose" class="form-input cms-select hp-filter" aria-label="Sale or rent">
        <option value="all">Sale and rent</option><option value="buy">For sale</option><option value="rent">For rent</option>
      </select>
      <select v-model="filter.status" class="form-input cms-select hp-filter" aria-label="Status">
        <option value="all">All statuses</option><option value="active">Active</option><option value="pending">Pending</option>
        <option value="sold">Sold</option><option value="rented">Rented</option>
      </select>
    </div>

    <div class="cms-table-wrap">
      <table class="cms-table">
        <thead><tr><th>Property</th><th>Type</th><th>Price</th><th>Status</th><th><span class="hp-sr">Actions</span></th></tr></thead>
        <tbody>
          <tr v-if="loading"><td colspan="5" class="cms-muted">Loading…</td></tr>
          <tr v-else-if="!filtered.length"><td colspan="5" class="cms-muted">No properties found.</td></tr>
          <tr v-for="p in filtered" :key="p.id">
            <td>
              <div class="hp-cell">
                <img :src="photo(p.images[0])" alt="" />
                <div>
                  <a :href="`${site}/en/properties/${p.slug}`" target="_blank" rel="noopener">{{ p.title }}</a>
                  <div class="cms-muted">{{ [p.neighborhood, p.city].filter(Boolean).join(', ') }}<template v-if="p.ownerId"> · placed by a member</template><template v-if="p.example"> · example</template></div>
                </div>
              </div>
            </td>
            <td class="hp-cap">{{ p.category }}, {{ p.purpose === 'buy' ? 'sale' : 'rent' }}</td>
            <td class="hp-num">{{ price(p) }}</td>
            <td>
              <select class="form-input cms-select" :value="p.status" :aria-label="`Status of ${p.title}`" @change="change(p, { status: ($event.target as HTMLSelectElement).value as HomeNetProperty['status'] })">
                <option value="active">Active</option><option value="pending">Pending</option><option value="sold">Sold</option><option value="rented">Rented</option>
              </select>
            </td>
            <td class="hp-row-actions">
              <button type="button" class="cms-icon-btn" :class="{ 'hp-on': p.featured }" :aria-pressed="p.featured" :aria-label="`Feature ${p.title}`" title="Show as featured" @click="change(p, { featured: !p.featured })"><Star :size="16" /></button>
              <button type="button" class="cms-icon-btn" :aria-label="`Edit ${p.title}`" title="Edit" @click="startEdit(p)"><Pencil :size="16" /></button>
              <button type="button" class="cms-icon-btn" :aria-label="`Delete ${p.title}`" title="Delete" @click="toDelete = p"><Trash2 :size="16" /></button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <AppModal :open="open" size="lg" :title="editing ? 'Edit property' : 'New property'" :busy="saving || uploading" @close="open = false">
      <p v-if="editing?.example" class="hp-examples">This is an example, and the site keeps calling it one. For a real home, close this and choose New property.</p>
      <form id="hp-form" class="cms-form" @submit.prevent="save">
        <label class="cms-field w-full"><span class="cms-label">Title <span class="req">*</span></span><input v-model="form.title" class="form-input" required maxlength="120" /></label>
        <label class="cms-field w-third"><span class="cms-label">For</span>
          <select v-model="form.purpose" class="form-input cms-select"><option value="buy">Sale</option><option value="rent">Rent</option></select></label>
        <label class="cms-field w-third"><span class="cms-label">Type</span>
          <select v-model="form.category" class="form-input cms-select"><option value="villa">Villa</option><option value="house">House</option><option value="apartment">Apartment</option><option value="office">Office</option><option value="plot">Plot</option></select></label>
        <label class="cms-field w-third"><span class="cms-label">Status</span>
          <select v-model="form.status" class="form-input cms-select"><option value="active">Active</option><option value="pending">Pending</option><option value="sold">Sold</option><option value="rented">Rented</option></select></label>
        <label class="cms-field w-half"><span class="cms-label">Price in AED <span class="req">*</span></span><input v-model.number="form.price" type="number" min="1" step="any" required class="form-input" /></label>
        <label v-if="form.purpose === 'rent'" class="cms-field w-half"><span class="cms-label">Rent per</span>
          <select v-model="form.pricePeriod" class="form-input cms-select"><option value="year">Year</option><option value="month">Month</option></select></label>
        <label class="cms-field w-third"><span class="cms-label">City <span class="req">*</span></span><input v-model="form.city" class="form-input" required maxlength="80" /></label>
        <label class="cms-field w-third"><span class="cms-label">Area</span><input v-model="form.neighborhood" class="form-input" maxlength="80" /></label>
        <label class="cms-field w-third"><span class="cms-label">Address</span><input v-model="form.address" class="form-input" maxlength="160" /></label>
        <label class="cms-field w-third"><span class="cms-label">Bedrooms</span><input v-model.number="form.bedrooms" type="number" min="0" max="50" required class="form-input" /></label>
        <label class="cms-field w-third"><span class="cms-label">Bathrooms</span><input v-model.number="form.bathrooms" type="number" min="0" max="50" required class="form-input" /></label>
        <label class="cms-field w-third"><span class="cms-label">Kitchens</span><input v-model.number="form.kitchens" type="number" min="0" max="20" required class="form-input" /></label>
        <label class="cms-field w-third"><span class="cms-label">Size (sq ft)</span><input v-model.number="form.areaSqft" type="number" min="0" required class="form-input" /></label>
        <label class="cms-field w-third"><span class="cms-label">Year built</span><input v-model="form.yearBuilt" type="number" min="1900" class="form-input" /></label>
        <label class="cms-field w-third"><span class="cms-label">Advisor</span>
          <select v-model="form.agentId" class="form-input cms-select"><option value="">None</option><option v-for="a in agents" :key="a.id" :value="a.id">{{ a.name }}, {{ a.agency }}</option></select></label>
        <HomenetPhotoField v-model="form.images" class="w-full" @busy="uploading = $event" />
        <label class="cms-field w-half"><span class="cms-label">Description</span><textarea v-model="form.description" class="form-input" rows="6" maxlength="8000" /></label>
        <label class="cms-field w-half"><span class="cms-label">Features, one per line</span><textarea v-model="form.amenities" class="form-input" rows="6" /></label>
        <label class="cms-check-row w-full"><input v-model="form.featured" type="checkbox" /> Show under “Featured residences”</label>

        <fieldset class="cms-group w-full">
          <legend class="cms-label">Arabic page</legend>
          <span class="cms-hint">Empty fields show the text above.</span>
          <div class="cms-form" lang="ar">
            <label class="cms-field w-full"><span class="cms-label" lang="en">Title</span><input v-model="form.ar.title" dir="rtl" class="form-input" maxlength="160" /></label>
            <label class="cms-field w-third"><span class="cms-label" lang="en">City</span><input v-model="form.ar.city" dir="rtl" class="form-input" maxlength="80" /></label>
            <label class="cms-field w-third"><span class="cms-label" lang="en">Area</span><input v-model="form.ar.neighborhood" dir="rtl" class="form-input" maxlength="80" /></label>
            <label class="cms-field w-third"><span class="cms-label" lang="en">Address</span><input v-model="form.ar.address" dir="rtl" class="form-input" maxlength="200" /></label>
            <label class="cms-field w-half"><span class="cms-label" lang="en">Description</span><textarea v-model="form.ar.description" dir="rtl" class="form-input" rows="5" /></label>
            <label class="cms-field w-half"><span class="cms-label" lang="en">Features, one per line</span><textarea v-model="form.ar.amenities" dir="rtl" class="form-input" rows="5" /></label>
          </div>
        </fieldset>
      </form>
      <template #footer>
        <span v-if="formError" class="cms-field-error hp-form-error" role="alert">{{ formError }}</span>
        <button type="button" class="btn btn-secondary" :disabled="saving" @click="open = false">Cancel</button>
        <button type="submit" form="hp-form" class="btn btn-primary" :disabled="saving || uploading">{{ saving ? 'Saving…' : 'Save' }}</button>
      </template>
    </AppModal>

    <ConfirmDialog :is-open="!!toDelete" danger title="Delete this property?" :message="`“${toDelete?.title}” and its photos are removed for good.`" confirm-label="Delete" @confirm="remove" @cancel="toDelete = null" />
    <ConfirmDialog :is-open="askExamples" danger title="Remove all examples?" :message="`${examples.length} made-up homes, advisors and articles are removed for good. What you or members added stays.`" confirm-label="Remove" @confirm="removeExamples" @cancel="askExamples = false" />
  </div>
</template>

<style scoped>
.hp-examples { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem 1.5rem; margin: 0 0 1rem; padding: 0.875rem 1rem; border-radius: var(--radius-lg); background: #fff1d6; color: #14213a; font-size: 0.875rem; }
.hp-examples p { margin: 0; max-width: 60ch; }
.hp-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr)); gap: 0.75rem; }
.hp-stats div { display: grid; gap: 0.25rem; padding: 0.875rem 1rem; background: var(--card); border: 1px solid var(--border); border-radius: var(--radius-lg); }
.hp-stats span { font-size: 0.75rem; color: var(--muted-foreground); }
.hp-stats strong { font-size: 1.25rem; font-variant-numeric: tabular-nums; }
.hp-filter { width: auto; }
.hp-cell { display: flex; align-items: center; gap: 0.75rem; min-width: 15rem; }
.hp-cell img { width: 3.5rem; height: 2.5rem; object-fit: cover; border-radius: var(--radius-md); flex: none; }
.hp-cap { text-transform: capitalize; }
.hp-num { font-variant-numeric: tabular-nums; white-space: nowrap; }
.hp-row-actions { white-space: nowrap; text-align: right; }
.hp-on { color: var(--warning-foreground); }
.hp-on :deep(svg) { fill: currentColor; }
.hp-form-error { margin-right: auto; }
.hp-sr { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden; }
</style>
