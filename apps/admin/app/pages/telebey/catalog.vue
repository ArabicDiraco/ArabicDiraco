<script setup lang="ts">
import { Boxes, Pencil, Plus, Trash2 } from 'lucide-vue-next';

useHead({ title: 'Telebey Global Catalog & Stores' });

interface StoreProduct {
  id: string;
  handle: string;
  name: string;
  description: string;
  priceCents: number;
  category: string;
  stock: number;
  image: string;
  isActive: boolean;
}

interface RetailStore {
  id: string;
  name: string;
  address: string;
  phone: string;
  hours: string;
  city: string;
  pinX: string;
  pinY: string;
}

interface SupportedCountry {
  id: string;
  name: string;
  flag: string;
  rowGroup: number;
}

const { problem, money } = useTelebey();
const tab = ref<'global' | 'products' | 'stores' | 'countries'>('global');
const products = ref<StoreProduct[]>([]);
const stores = ref<RetailStore[]>([]);
const countries = ref<SupportedCountry[]>([]);
const loading = ref(true);
const error = ref('');
const notice = ref('');

const prodOpen = ref(false);
const prodSaving = ref(false);
const prodError = ref('');
const editingProd = ref<StoreProduct | null>(null);
const deletingProd = ref<StoreProduct | null>(null);

const prodForm = ref({
  name: '',
  description: '',
  priceDollars: 99,
  category: 'Smartphones',
  stock: 25,
  image: '/products/phone-z1.svg',
  isActive: true,
});

const storeOpen = ref(false);
const storeSaving = ref(false);
const storeError = ref('');
const deletingStore = ref<RetailStore | null>(null);

const storeForm = ref({
  name: '',
  address: '',
  phone: '',
  hours: '9:00 AM - 8:00 PM',
  city: '',
  pinX: '50%',
  pinY: '50%',
});

const countryOpen = ref(false);
const countrySaving = ref(false);
const countryError = ref('');
const deletingCountry = ref<SupportedCountry | null>(null);
const countryForm = ref({ name: '', flag: '🌍', rowGroup: 1 });

async function load() {
  loading.value = true;
  try {
    const [pRes, sRes, cRes] = await Promise.all([
      $fetch<{ items: StoreProduct[] }>('/api/telebey/products', { query: { all: '1' } }),
      $fetch<{ items: RetailStore[] }>('/api/telebey/stores', { query: { all: '1' } }),
      $fetch<{ items: SupportedCountry[] }>('/api/telebey/countries', { query: { all: '1' } }),
    ]);
    products.value = pRes.items;
    stores.value = sRes.items;
    countries.value = cRes.items;
    error.value = '';
  } catch (e) {
    error.value = problem(e);
  } finally {
    loading.value = false;
  }
}

function startProd(p: StoreProduct | null) {
  editingProd.value = p;
  prodForm.value = p
    ? {
        name: p.name,
        description: p.description,
        priceDollars: Number((p.priceCents / 100).toFixed(2)),
        category: p.category,
        stock: p.stock,
        image: p.image,
        isActive: p.isActive,
      }
    : { name: '', description: '', priceDollars: 99, category: 'Smartphones', stock: 25, image: '/products/phone-z1.svg', isActive: true };
  prodError.value = '';
  prodOpen.value = true;
}

async function saveProd() {
  prodSaving.value = true;
  prodError.value = '';
  const body = {
    name: prodForm.value.name,
    description: prodForm.value.description,
    priceCents: Math.round(Number(prodForm.value.priceDollars) * 100),
    category: prodForm.value.category,
    stock: Number(prodForm.value.stock),
    image: prodForm.value.image,
    isActive: prodForm.value.isActive,
  };
  try {
    if (editingProd.value) await $fetch(`/api/telebey/products/${editingProd.value.id}`, { method: 'PATCH', body });
    else await $fetch('/api/telebey/products', { method: 'POST', body });
    notice.value = `${prodForm.value.name} saved and live on /shop.`;
    prodOpen.value = false;
    await load();
  } catch (e) {
    prodError.value = problem(e);
  } finally {
    prodSaving.value = false;
  }
}

async function confirmDeleteProd() {
  const target = deletingProd.value;
  deletingProd.value = null;
  if (!target) return;
  try {
    await $fetch(`/api/telebey/products/${target.id}`, { method: 'DELETE' });
    notice.value = `${target.name} removed.`;
    await load();
  } catch (e) {
    error.value = problem(e);
  }
}

function startStore() {
  storeForm.value = { name: '', address: '', phone: '', hours: '9:00 AM - 8:00 PM', city: '', pinX: '48%', pinY: '42%' };
  storeError.value = '';
  storeOpen.value = true;
}

async function saveStore() {
  storeSaving.value = true;
  storeError.value = '';
  try {
    await $fetch('/api/telebey/stores', { method: 'POST', body: storeForm.value });
    notice.value = `${storeForm.value.name} added to /find-store.`;
    storeOpen.value = false;
    await load();
  } catch (e) {
    storeError.value = problem(e);
  } finally {
    storeSaving.value = false;
  }
}

async function confirmDeleteStore() {
  const target = deletingStore.value;
  deletingStore.value = null;
  if (!target) return;
  try {
    await $fetch(`/api/telebey/stores/${target.id}`, { method: 'DELETE' });
    notice.value = `${target.name} removed.`;
    await load();
  } catch (e) {
    error.value = problem(e);
  }
}

function startCountry() {
  countryForm.value = { name: '', flag: '🇦🇪', rowGroup: 1 };
  countryError.value = '';
  countryOpen.value = true;
}

async function saveCountry() {
  countrySaving.value = true;
  countryError.value = '';
  try {
    await $fetch('/api/telebey/countries', { method: 'POST', body: countryForm.value });
    notice.value = `${countryForm.value.name} added to roaming coverage.`;
    countryOpen.value = false;
    await load();
  } catch (e) {
    countryError.value = problem(e);
  } finally {
    countrySaving.value = false;
  }
}

async function confirmDeleteCountry() {
  const target = deletingCountry.value;
  deletingCountry.value = null;
  if (!target) return;
  try {
    await $fetch(`/api/telebey/countries/${target.id}`, { method: 'DELETE' });
    notice.value = `${target.name} removed.`;
    await load();
  } catch (e) {
    error.value = problem(e);
  }
}

onMounted(load);
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><Boxes :size="22" /> Telebey Global Catalog &amp; Stores</h1>
        <p class="cms-desc">Manage the global electronics &amp; telecom PIM catalog, verified data sources, imports, media, QC, multi-country markets, live /shop devices, and retail locations.</p>
      </div>
      <div>
        <button v-if="tab === 'products'" type="button" class="btn btn-primary" @click="startProd(null)">
          <Plus :size="15" /> New Product
        </button>
        <button v-else-if="tab === 'stores'" type="button" class="btn btn-primary" @click="startStore">
          <Plus :size="15" /> Add Store
        </button>
        <button v-else-if="tab === 'countries'" type="button" class="btn btn-primary" @click="startCountry">
          <Plus :size="15" /> Add Country
        </button>
      </div>
    </div>

    <div class="tb-tabs">
      <button type="button" :class="['tb-tab', { active: tab === 'global' }]" @click="tab = 'global'">
        Global Catalog (PIM)
      </button>
      <button type="button" :class="['tb-tab', { active: tab === 'products' }]" @click="tab = 'products'">
        Shop Products ({{ products.length }})
      </button>
      <button type="button" :class="['tb-tab', { active: tab === 'stores' }]" @click="tab = 'stores'">
        Store Locations ({{ stores.length }})
      </button>
      <button type="button" :class="['tb-tab', { active: tab === 'countries' }]" @click="tab = 'countries'">
        Countries ({{ countries.length }})
      </button>
    </div>

    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>
    <p v-if="loading && !products.length && tab !== 'global'" class="cms-muted">Loading…</p>

    <TelebeyGlobalCatalogWorkspace v-if="tab === 'global'" @published="load" />

    <div v-else-if="tab === 'products'" class="cms-card tb-table-wrap">
      <table class="tb-table">
        <thead>
          <tr>
            <th>Product</th>
            <th>Category</th>
            <th>Price</th>
            <th>Stock</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in products" :key="p.id">
            <td>
              <strong>{{ p.name }}</strong>
              <div class="cms-muted">{{ p.description }}</div>
            </td>
            <td>{{ p.category }}</td>
            <td><strong>{{ money(p.priceCents) }}</strong></td>
            <td>{{ p.stock }}</td>
            <td><span :class="['tb-state', p.isActive ? 'live' : 'off']">{{ p.isActive ? 'Live' : 'Hidden' }}</span></td>
            <td>
              <div class="tb-row-actions">
                <button type="button" class="cms-icon-btn" title="Edit" @click="startProd(p)"><Pencil :size="16" /></button>
                <button type="button" class="cms-icon-btn" title="Delete" @click="deletingProd = p"><Trash2 :size="16" /></button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-else-if="tab === 'stores'" class="cms-card tb-table-wrap">
      <table class="tb-table">
        <thead>
          <tr>
            <th>Store</th>
            <th>City</th>
            <th>Phone &amp; Hours</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="s in stores" :key="s.id">
            <td>
              <strong>{{ s.name }}</strong>
              <div class="cms-muted">{{ s.address }}</div>
            </td>
            <td>{{ s.city }}</td>
            <td>
              <div>{{ s.phone }}</div>
              <div class="cms-muted">{{ s.hours }}</div>
            </td>
            <td>
              <button type="button" class="cms-icon-btn" title="Delete store" @click="deletingStore = s"><Trash2 :size="16" /></button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-else class="cms-card tb-table-wrap">
      <table class="tb-table">
        <thead>
          <tr>
            <th>Country</th>
            <th>Marquee Row</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="c in countries" :key="c.id">
            <td><strong>{{ c.flag }} {{ c.name }}</strong></td>
            <td>Row {{ c.rowGroup }}</td>
            <td>
              <button type="button" class="cms-icon-btn" title="Remove country" @click="deletingCountry = c"><Trash2 :size="16" /></button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <AppModal :open="prodOpen" size="md" :title="editingProd ? `Edit ${editingProd.name}` : 'New Product'" :busy="prodSaving" @close="prodOpen = false">
      <form id="tb-prod-form" class="cms-form" @submit.prevent="saveProd">
        <label class="cms-field w-full"><span class="cms-label">Name <span class="req">*</span></span><input v-model="prodForm.name" required class="form-input" /></label>
        <label class="cms-field w-third"><span class="cms-label">Price (USD)</span><input v-model.number="prodForm.priceDollars" type="number" min="0" step="0.01" required class="form-input" /></label>
        <label class="cms-field w-third"><span class="cms-label">Category</span>
          <select v-model="prodForm.category" class="form-input">
            <option>Smartphones</option>
            <option>Routers</option>
            <option>Accessories</option>
            <option>Plans</option>
          </select>
        </label>
        <label class="cms-field w-third"><span class="cms-label">Stock</span><input v-model.number="prodForm.stock" type="number" min="0" required class="form-input" /></label>
        <label class="cms-field w-full"><span class="cms-label">Image Path</span><input v-model="prodForm.image" class="form-input" /></label>
        <label class="cms-field w-full"><span class="cms-label">Description</span><textarea v-model="prodForm.description" rows="3" class="form-input" /></label>
        <label class="cms-check-row w-full"><input v-model="prodForm.isActive" type="checkbox" /> Visible on /shop</label>
      </form>
      <template #footer>
        <span v-if="prodError" class="cms-field-error" role="alert">{{ prodError }}</span>
        <button type="button" class="btn btn-secondary" :disabled="prodSaving" @click="prodOpen = false">Cancel</button>
        <button type="submit" form="tb-prod-form" class="btn btn-primary" :disabled="prodSaving">{{ prodSaving ? 'Saving…' : 'Save' }}</button>
      </template>
    </AppModal>

    <AppModal :open="storeOpen" size="md" title="Add Store Location" :busy="storeSaving" @close="storeOpen = false">
      <form id="tb-store-form" class="cms-form" @submit.prevent="saveStore">
        <label class="cms-field w-half"><span class="cms-label">Store Name <span class="req">*</span></span><input v-model="storeForm.name" required class="form-input" /></label>
        <label class="cms-field w-half"><span class="cms-label">City <span class="req">*</span></span><input v-model="storeForm.city" required class="form-input" /></label>
        <label class="cms-field w-full"><span class="cms-label">Address <span class="req">*</span></span><input v-model="storeForm.address" required class="form-input" /></label>
        <label class="cms-field w-half"><span class="cms-label">Phone</span><input v-model="storeForm.phone" class="form-input" /></label>
        <label class="cms-field w-half"><span class="cms-label">Hours</span><input v-model="storeForm.hours" class="form-input" /></label>
      </form>
      <template #footer>
        <span v-if="storeError" class="cms-field-error" role="alert">{{ storeError }}</span>
        <button type="button" class="btn btn-secondary" :disabled="storeSaving" @click="storeOpen = false">Cancel</button>
        <button type="submit" form="tb-store-form" class="btn btn-primary" :disabled="storeSaving">{{ storeSaving ? 'Saving…' : 'Add Store' }}</button>
      </template>
    </AppModal>

    <AppModal :open="countryOpen" size="sm" title="Add Supported Country" :busy="countrySaving" @close="countryOpen = false">
      <form id="tb-country-form" class="cms-form" @submit.prevent="saveCountry">
        <label class="cms-field w-full"><span class="cms-label">Country Name <span class="req">*</span></span><input v-model="countryForm.name" required class="form-input" placeholder="e.g. Germany" /></label>
        <label class="cms-field w-half"><span class="cms-label">Flag</span><input v-model="countryForm.flag" class="form-input" placeholder="🇩🇪" /></label>
        <label class="cms-field w-half"><span class="cms-label">Row</span>
          <select v-model.number="countryForm.rowGroup" class="form-input">
            <option :value="1">Row 1</option>
            <option :value="2">Row 2</option>
            <option :value="3">Row 3</option>
          </select>
        </label>
      </form>
      <template #footer>
        <span v-if="countryError" class="cms-field-error" role="alert">{{ countryError }}</span>
        <button type="button" class="btn btn-secondary" :disabled="countrySaving" @click="countryOpen = false">Cancel</button>
        <button type="submit" form="tb-country-form" class="btn btn-primary" :disabled="countrySaving">{{ countrySaving ? 'Saving…' : 'Add' }}</button>
      </template>
    </AppModal>

    <ConfirmDialog :is-open="!!deletingProd" danger :title="`Delete ${deletingProd?.name}?`" message="Removes this product from /shop." confirm-label="Delete" @confirm="confirmDeleteProd" @cancel="deletingProd = null" />
    <ConfirmDialog :is-open="!!deletingStore" danger :title="`Delete ${deletingStore?.name}?`" message="Removes this store from /find-store." confirm-label="Delete" @confirm="confirmDeleteStore" @cancel="deletingStore = null" />
    <ConfirmDialog :is-open="!!deletingCountry" danger :title="`Remove ${deletingCountry?.name}?`" message="Removes this country from the roaming coverage marquee." confirm-label="Remove" @confirm="confirmDeleteCountry" @cancel="deletingCountry = null" />
  </div>
</template>

<style scoped>
.tb-tabs { display: flex; gap: 0.5rem; margin-bottom: 1rem; }
.tb-tab { border: 1px solid var(--color-border, #e5e7eb); background: #fff; padding: 0.5rem 1rem; border-radius: 999px; font-weight: 600; font-size: 0.86rem; cursor: pointer; }
.tb-tab.active { background: #111827; color: #fff; border-color: #111827; }
.tb-table-wrap { overflow-x: auto; padding: 0; }
.tb-table { width: 100%; border-collapse: collapse; font-size: 0.86rem; }
.tb-table th, .tb-table td { text-align: left; padding: 0.8rem 0.9rem; border-bottom: 1px solid var(--color-border, #e5e7eb); vertical-align: middle; }
.tb-table th { font-size: 0.74rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--color-text-muted, #64748b); }
.tb-state { font-size: 0.74rem; font-weight: 700; padding: 0.16rem 0.55rem; border-radius: 999px; }
.tb-state.live { background: #dcfce7; color: #166534; }
.tb-state.off { background: #f3f4f6; color: #4b5563; }
.tb-row-actions { display: flex; gap: 0.35rem; }
</style>
