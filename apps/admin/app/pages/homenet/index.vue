<script setup lang="ts">
import { Building2, ExternalLink, Plus, RefreshCw, Star, Trash2 } from 'lucide-vue-next';

useHead({ title: 'HomeNet Properties' });

interface HomeNetAgent {
  id: string;
  name: string;
  agency: string;
  city: string;
}

interface HomeNetProperty {
  id: string;
  slug: string;
  title: string;
  purpose: 'buy' | 'rent';
  category: 'house' | 'apartment' | 'villa' | 'office' | 'plot';
  price: number;
  currency: string;
  pricePeriod: 'total' | 'month' | 'year';
  city: string;
  neighborhood: string;
  address: string;
  bedrooms: number;
  bathrooms: number;
  areaSqft: number;
  featured: boolean;
  status: 'active' | 'pending' | 'sold' | 'rented';
  description: string;
  images: string[];
  agentId: string | null;
}

interface HomeNetStats {
  totalProperties: number;
  activeProperties: number;
  forSale: number;
  forRent: number;
  featuredProperties: number;
  totalAgents: number;
  totalLeads: number;
  newLeads: number;
  portfolioValue: number;
}

const route = useRoute();
const properties = ref<HomeNetProperty[]>([]);
const agents = ref<HomeNetAgent[]>([]);
const stats = ref<HomeNetStats | null>(null);
const loading = ref(true);
const error = ref('');
const notice = ref('');

const filter = reactive({ q: '', purpose: 'all', status: 'all' });
const createOpen = ref(route.query.new === '1');
const saving = ref(false);

const draft = reactive({
  title: '',
  purpose: 'buy' as 'buy' | 'rent',
  category: 'villa' as 'house' | 'apartment' | 'villa' | 'office' | 'plot',
  price: 1500000,
  city: 'Dubai',
  neighborhood: '',
  address: '',
  bedrooms: 4,
  bathrooms: 4,
  areaSqft: 3600,
  featured: false,
  image: '/homenet/images/house1.jpg',
  amenities: 'Pool, Smart Home, Parking',
  description: '',
  agentId: 'agt_layla',
});

const webOrigin = 'http://localhost:3000';

async function loadAll() {
  loading.value = true;
  error.value = '';
  try {
    const [pRes, aRes, sRes] = await Promise.all([
      $fetch<{ items: HomeNetProperty[] }>('/api/homenet/properties', { query: { all: '1' } }),
      $fetch<{ items: HomeNetAgent[] }>('/api/homenet/agents'),
      $fetch<HomeNetStats>('/api/homenet/stats'),
    ]);
    properties.value = pRes.items || [];
    agents.value = aRes.items || [];
    stats.value = sRes;
  } catch (e: any) {
    error.value = e?.data?.error || e?.message || 'Failed to load HomeNet data.';
  } finally {
    loading.value = false;
  }
}

const filtered = computed(() =>
  properties.value.filter((p) => {
    if (filter.purpose !== 'all' && p.purpose !== filter.purpose) return false;
    if (filter.status !== 'all' && p.status !== filter.status) return false;
    if (filter.q.trim()) {
      const q = filter.q.trim().toLowerCase();
      if (!`${p.title} ${p.city} ${p.neighborhood} ${p.category}`.toLowerCase().includes(q)) return false;
    }
    return true;
  }),
);

async function submitNew() {
  saving.value = true;
  error.value = '';
  try {
    await $fetch('/api/homenet/properties', {
      method: 'POST',
      body: {
        ...draft,
        amenities: draft.amenities.split(',').map((s) => s.trim()).filter(Boolean),
        images: draft.image ? [draft.image] : [],
      },
    });
    createOpen.value = false;
    draft.title = '';
    draft.neighborhood = '';
    draft.address = '';
    draft.description = '';
    notice.value = 'Property published to HomeNet.';
    await loadAll();
  } catch (e: any) {
    error.value = e?.data?.error || 'Could not create property.';
  } finally {
    saving.value = false;
  }
}

async function toggleFeatured(p: HomeNetProperty) {
  await $fetch(`/api/homenet/properties/${p.id}`, {
    method: 'PATCH',
    body: { featured: !p.featured },
  });
  await loadAll();
}

async function changeStatus(p: HomeNetProperty, status: string) {
  await $fetch(`/api/homenet/properties/${p.id}`, {
    method: 'PATCH',
    body: { status },
  });
  await loadAll();
}

async function removeProperty(p: HomeNetProperty) {
  if (!confirm(`Delete "${p.title}"?`)) return;
  await $fetch(`/api/homenet/properties/${p.id}`, { method: 'DELETE' });
  notice.value = `Deleted ${p.title}.`;
  await loadAll();
}

function fmtPrice(p: HomeNetProperty) {
  const n = p.price.toLocaleString('en-US', { style: 'currency', currency: p.currency || 'USD', maximumFractionDigits: 0 });
  return p.pricePeriod === 'month' ? `${n}/mo` : n;
}

onMounted(loadAll);
</script>

<template>
  <div class="hn-admin">
    <div class="hn-head">
      <div>
        <h1 class="hn-title"><Building2 :size="22" /> HomeNet Properties</h1>
        <p class="hn-sub">Manage real estate listings synced across the HomeNet web portal and OnProperty Flutter app.</p>
      </div>
      <div class="hn-actions">
        <a :href="`${webOrigin}/homenet`" target="_blank" rel="noopener" class="hn-btn ghost">
          <ExternalLink :size="15" /> View HomeNet
        </a>
        <button type="button" class="hn-btn ghost" @click="loadAll" :disabled="loading">
          <RefreshCw :size="15" /> Refresh
        </button>
        <button type="button" class="hn-btn primary" @click="createOpen = true">
          <Plus :size="15" /> New Property
        </button>
      </div>
    </div>

    <div v-if="stats" class="hn-stats">
      <div class="hn-stat"><span>Active listings</span><strong>{{ stats.activeProperties }}</strong></div>
      <div class="hn-stat"><span>For sale / rent</span><strong>{{ stats.forSale }} / {{ stats.forRent }}</strong></div>
      <div class="hn-stat"><span>Portfolio value</span><strong>${{ (stats.portfolioValue / 1e6).toFixed(1) }}M</strong></div>
      <div class="hn-stat"><span>Agents</span><strong>{{ stats.totalAgents }}</strong></div>
      <div class="hn-stat"><span>New leads</span><strong>{{ stats.newLeads }}</strong></div>
    </div>

    <div v-if="error" class="hn-alert err">{{ error }}</div>
    <div v-if="notice" class="hn-alert ok">{{ notice }}</div>

    <div class="hn-filters">
      <input v-model="filter.q" class="hn-input" type="search" placeholder="Filter by title, city, neighborhood…" />
      <select v-model="filter.purpose" class="hn-select">
        <option value="all">Buy &amp; Rent</option>
        <option value="buy">For Sale</option>
        <option value="rent">For Rent</option>
      </select>
      <select v-model="filter.status" class="hn-select">
        <option value="all">All statuses</option>
        <option value="active">Active</option>
        <option value="pending">Pending</option>
        <option value="sold">Sold</option>
        <option value="rented">Rented</option>
      </select>
    </div>

    <div class="hn-card">
      <table class="hn-table">
        <thead>
          <tr>
            <th>Property</th>
            <th>Type</th>
            <th>Price</th>
            <th>Location</th>
            <th>Status</th>
            <th>Featured</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="loading"><td colspan="7" class="hn-empty">Loading HomeNet listings…</td></tr>
          <tr v-else-if="filtered.length === 0"><td colspan="7" class="hn-empty">No properties match your filters.</td></tr>
          <tr v-for="p in filtered" :key="p.id">
            <td>
              <div class="hn-prop-cell">
                <img :src="p.images[0]?.startsWith('http') ? p.images[0] : `${webOrigin}${p.images[0]}`" alt="" />
                <div>
                  <a :href="`${webOrigin}/homenet/${p.slug}`" target="_blank" rel="noopener">{{ p.title }}</a>
                  <small>{{ p.bedrooms }} bd · {{ p.bathrooms }} ba · {{ p.areaSqft.toLocaleString() }} sq ft</small>
                </div>
              </div>
            </td>
            <td class="cap">{{ p.purpose }} · {{ p.category }}</td>
            <td class="num">{{ fmtPrice(p) }}</td>
            <td>{{ p.neighborhood ? `${p.neighborhood}, ` : '' }}{{ p.city }}</td>
            <td>
              <select class="hn-status" :value="p.status" @change="changeStatus(p, ($event.target as HTMLSelectElement).value)">
                <option value="active">Active</option>
                <option value="pending">Pending</option>
                <option value="sold">Sold</option>
                <option value="rented">Rented</option>
              </select>
            </td>
            <td>
              <button type="button" class="hn-icon-btn" :class="{ on: p.featured }" @click="toggleFeatured(p)" title="Toggle featured">
                <Star :size="16" />
              </button>
            </td>
            <td>
              <button type="button" class="hn-icon-btn danger" @click="removeProperty(p)" title="Delete listing">
                <Trash2 :size="16" />
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Create property modal -->
    <div v-if="createOpen" class="hn-modal-bg" @click.self="createOpen = false">
      <div class="hn-modal">
        <h2>New HomeNet Property</h2>
        <form class="hn-form" @submit.prevent="submitNew">
          <label class="span-2">Title *<input v-model="draft.title" required class="hn-input" /></label>
          <label>Purpose
            <select v-model="draft.purpose" class="hn-select"><option value="buy">For Sale</option><option value="rent">For Rent</option></select>
          </label>
          <label>Category
            <select v-model="draft.category" class="hn-select">
              <option value="villa">Villa</option><option value="house">House</option><option value="apartment">Apartment</option><option value="office">Office</option><option value="plot">Plot</option>
            </select>
          </label>
          <label>Price (USD) *<input v-model.number="draft.price" type="number" min="1" required class="hn-input" /></label>
          <label>City *<input v-model="draft.city" required class="hn-input" /></label>
          <label>Neighborhood<input v-model="draft.neighborhood" class="hn-input" /></label>
          <label>Area (sq ft)<input v-model.number="draft.areaSqft" type="number" min="0" class="hn-input" /></label>
          <label>Bedrooms<input v-model.number="draft.bedrooms" type="number" min="0" class="hn-input" /></label>
          <label>Bathrooms<input v-model.number="draft.bathrooms" type="number" min="0" class="hn-input" /></label>
          <label class="span-2">Agent
            <select v-model="draft.agentId" class="hn-select">
              <option v-for="a in agents" :key="a.id" :value="a.id">{{ a.name }} ({{ a.city }})</option>
            </select>
          </label>
          <label class="span-2">Image URL<input v-model="draft.image" class="hn-input" /></label>
          <label class="span-2">Description<textarea v-model="draft.description" rows="3" class="hn-input"></textarea></label>
          <label class="hn-check span-2"><input v-model="draft.featured" type="checkbox" /> Feature on HomeNet homepage</label>
          <div class="hn-modal-actions span-2">
            <button type="button" class="hn-btn ghost" @click="createOpen = false">Cancel</button>
            <button type="submit" class="hn-btn primary" :disabled="saving">{{ saving ? 'Saving…' : 'Publish property' }}</button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>

<style scoped>
.hn-admin { display: grid; gap: 1.25rem; }
.hn-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; flex-wrap: wrap; }
.hn-title { margin: 0; display: flex; align-items: center; gap: 0.5rem; font-size: 1.4rem; }
.hn-sub { margin: 0.25rem 0 0; color: #64748b; font-size: 0.9rem; }
.hn-actions { display: flex; gap: 0.5rem; flex-wrap: wrap; }
.hn-btn { display: inline-flex; align-items: center; gap: 0.4rem; height: 2.35rem; padding: 0 0.95rem; border-radius: 8px; border: 1px solid #cbd5e1; background: #fff; color: #0f172a; font-weight: 600; font-size: 0.85rem; cursor: pointer; text-decoration: none; }
.hn-btn.primary { background: #121417; border-color: #121417; color: #fff; }
.hn-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 0.75rem; }
.hn-stat { padding: 0.95rem 1.1rem; border-radius: 12px; background: #fff; border: 1px solid #e2e8f0; display: grid; gap: 0.2rem; }
.hn-stat span { font-size: 0.78rem; color: #64748b; font-weight: 600; }
.hn-stat strong { font-size: 1.35rem; color: #0f172a; }
.hn-alert { padding: 0.75rem 1rem; border-radius: 10px; font-size: 0.875rem; font-weight: 600; }
.hn-alert.err { background: #fef2f2; color: #b91c1c; }
.hn-alert.ok { background: #ecfdf5; color: #047857; }
.hn-filters { display: flex; gap: 0.65rem; flex-wrap: wrap; }
.hn-input, .hn-select { height: 2.35rem; padding: 0 0.75rem; border: 1px solid #cbd5e1; border-radius: 8px; background: #fff; font: inherit; font-size: 0.875rem; }
.hn-filters .hn-input { flex: 1 1 16rem; }
.hn-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: auto; }
.hn-table { width: 100%; border-collapse: collapse; font-size: 0.875rem; }
.hn-table th, .hn-table td { padding: 0.8rem 0.9rem; border-bottom: 1px solid #f1f5f9; text-align: left; }
.hn-table th { font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.04em; color: #64748b; background: #f8fafc; }
.hn-prop-cell { display: flex; align-items: center; gap: 0.75rem; }
.hn-prop-cell img { width: 52px; height: 38px; border-radius: 6px; object-fit: cover; flex: none; }
.hn-prop-cell a { font-weight: 600; color: #0f172a; text-decoration: none; display: block; }
.hn-prop-cell small { color: #64748b; font-size: 0.78rem; }
.cap { text-transform: capitalize; }
.num { font-weight: 700; font-variant-numeric: tabular-nums; }
.hn-status { height: 2rem; padding: 0 0.5rem; border-radius: 6px; border: 1px solid #cbd5e1; background: #fff; font: inherit; font-size: 0.8rem; }
.hn-icon-btn { width: 2rem; height: 2rem; border-radius: 6px; border: 1px solid #e2e8f0; background: #fff; display: grid; place-items: center; cursor: pointer; color: #64748b; }
.hn-icon-btn.on { color: #d97706; border-color: #fde68a; background: #fffbeb; }
.hn-icon-btn.danger:hover { color: #dc2626; border-color: #fecaca; background: #fef2f2; }
.hn-empty { text-align: center; color: #64748b; padding: 2rem !important; }
.hn-modal-bg { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.45); display: grid; place-items: center; z-index: 60; padding: 1rem; }
.hn-modal { width: min(560px, 100%); max-height: 90vh; overflow: auto; background: #fff; border-radius: 14px; padding: 1.4rem; }
.hn-modal h2 { margin: 0 0 1rem; font-size: 1.15rem; }
.hn-form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.75rem; }
.hn-form label { display: grid; gap: 0.25rem; font-size: 0.8rem; font-weight: 600; color: #334155; }
.hn-form textarea.hn-input { height: auto; padding: 0.5rem 0.75rem; }
.span-2 { grid-column: 1 / -1; }
.hn-check { display: flex !important; align-items: center; gap: 0.5rem; }
.hn-modal-actions { display: flex; justify-content: flex-end; gap: 0.5rem; margin-top: 0.5rem; }
</style>
