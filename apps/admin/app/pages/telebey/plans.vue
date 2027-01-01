<script setup lang="ts">
import { ExternalLink, Pencil, Plus, Trash2, Wifi } from 'lucide-vue-next';

useHead({ title: 'Telebey Mobile Plans' });

interface ApiPlan {
  id: string;
  code: string;
  name: string;
  description: string;
  dataLabel: string;
  dataLimitMb: number;
  priceCents: number;
  validityDays: number;
  features: string[];
  popular: boolean;
  isActive: boolean;
  sortOrder: number;
  kind: 'plan' | 'topup' | 'homenet';
  coverage: 'local' | 'regional' | 'global';
  countries: string[];
  /** What the network gives the SIM: its speed and priority. */
  profileId: string | null;
}
interface Profile { id: string; title: string; ambrDlValue: number; ambrDlUnit: number; ambrUlValue: number; ambrUlUnit: number }

const { site, problem, money, ambrUnitLabel } = useTelebey();
const plans = ref<ApiPlan[]>([]);
const loading = ref(true);
const error = ref('');
const notice = ref('');

const blank = () => ({
  name: '',
  code: '',
  description: '',
  dataLabel: '10GB',
  dataLimitMb: 10240,
  priceDollars: 25,
  validityDays: 30,
  featuresText: '10GB of data\nNo contract, renew when you want',
  popular: false,
  isActive: true,
  sortOrder: 10,
  kind: 'plan' as ApiPlan['kind'],
  coverage: 'local' as ApiPlan['coverage'],
  countriesText: '',
  profileId: '',
});
/** HomeNet: internet at home, sold on /homenet instead of /plans. */
const blankHome = () => ({
  ...blank(), kind: 'homenet' as ApiPlan['kind'], dataLabel: 'Unlimited', dataLimitMb: -1, priceDollars: 0, featuresText: '',
});
const profiles = ref<Profile[]>([]);
const speed = (p?: Profile) => (p ? `${p.ambrDlValue} ${ambrUnitLabel(p.ambrDlUnit)} down, ${p.ambrUlValue} ${ambrUnitLabel(p.ambrUlUnit)} up` : '');

/** What each plan is bought as, by its id. Empty while no supplier is connected. */
const bought = ref(new Map<string, PlanPackages>());
async function loadBought() {
  const state = await $fetch<SupplierState>('/api/telebey/supplier').catch(() => null);
  bought.value = new Map(state?.sellers.length ? state.plans.map((p) => [p.id, p]) : []);
  sellerNames.value = Object.fromEntries((state?.sellers ?? []).map((s) => [s.id, s.name]));
}
const sellerNames = ref<Record<string, string>>({});
/** Who delivers it and for how much, or that nobody can. Nothing when there is nothing to say. */
function boughtAs(p: ApiPlan): { ok: boolean; text: string } | null {
  const row = bought.value.get(p.id);
  if (!row) return null;
  const first = row.sellers.find(isPackage);
  if (!first) return { ok: false, text: 'No supplier has a package for this, so nobody can order it.' };
  const cost = first.costCents === null ? '' : ` for ${money(first.costCents)}`;
  return { ok: first.costCents === null || first.costCents < p.priceCents, text: `Bought at ${sellerNames.value[first.supplier] ?? first.supplier}${cost}` };
}

const form = ref(blank());
const editing = ref<ApiPlan | null>(null);
const open = ref(false);
const saving = ref(false);
const formError = ref('');
const deleting = ref<ApiPlan | null>(null);

async function load() {
  loading.value = true;
  try {
    const res = await $fetch<{ items: ApiPlan[] }>('/api/telebey/plans', { query: { all: '1' } });
    plans.value = res.items;
    profiles.value = (await $fetch<{ items: Profile[] }>('/api/telebey/profiles')).items;
    error.value = '';
    void loadBought();
  } catch (e) {
    error.value = problem(e);
  } finally {
    loading.value = false;
  }
}

function start(p: ApiPlan | null, home = false) {
  editing.value = p;
  form.value = p
    ? {
        name: p.name,
        code: p.code,
        description: p.description,
        dataLabel: p.dataLabel,
        dataLimitMb: p.dataLimitMb,
        priceDollars: Number((p.priceCents / 100).toFixed(2)),
        validityDays: p.validityDays,
        featuresText: p.features.join('\n'),
        popular: p.popular,
        isActive: p.isActive,
        sortOrder: p.sortOrder,
        kind: p.kind,
        coverage: p.coverage,
        countriesText: p.countries.join(', '),
        profileId: p.profileId ?? '',
      }
    : home
      ? blankHome()
      : blank();
  formError.value = '';
  open.value = true;
}

async function save() {
  saving.value = true;
  formError.value = '';
  const body = {
    name: form.value.name,
    code: form.value.code || undefined,
    description: form.value.description,
    dataLabel: form.value.dataLabel,
    dataLimitMb: Number(form.value.dataLimitMb),
    priceCents: Math.round(Number(form.value.priceDollars) * 100),
    validityDays: Number(form.value.validityDays),
    features: form.value.featuresText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean),
    popular: form.value.popular,
    isActive: form.value.isActive,
    sortOrder: Number(form.value.sortOrder),
    kind: form.value.kind,
    coverage: form.value.coverage,
    countries: form.value.countriesText.split(/[,\n]/).map((s) => s.trim()).filter(Boolean),
    ...(form.value.profileId ? { profileId: form.value.profileId } : {}),
  };

  try {
    if (editing.value) await $fetch(`/api/telebey/plans/${editing.value.id}`, { method: 'PATCH', body });
    else await $fetch('/api/telebey/plans', { method: 'POST', body });
    notice.value = `${form.value.name} saved and synced to Telebey ${form.value.kind === 'homenet' ? '/homenet' : '/plans'}.`;
    open.value = false;
    await load();
  } catch (e) {
    formError.value = problem(e);
  } finally {
    saving.value = false;
  }
}

async function toggleActive(p: ApiPlan) {
  try {
    await $fetch(`/api/telebey/plans/${p.id}`, { method: 'PATCH', body: { isActive: !p.isActive } });
    notice.value = `${p.name} is now ${!p.isActive ? `live on ${p.kind === 'homenet' ? '/homenet' : '/plans'}` : 'hidden'}.`;
    await load();
  } catch (e) {
    error.value = problem(e);
  }
}

async function removeConfirmed() {
  const target = deleting.value;
  deleting.value = null;
  if (!target) return;
  try {
    await $fetch(`/api/telebey/plans/${target.id}`, { method: 'DELETE' });
    notice.value = `${target.name} deleted.`;
    await load();
  } catch (e) {
    error.value = problem(e);
  }
}

onMounted(async () => {
  await load();
  if (useRoute().query.new === 'homenet') start(null, true);
});
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><Wifi :size="22" /> Telebey Mobile Plans</h1>
        <p class="cms-desc">
          Manage 5G plans served by Telebey ApiGate. Active plans publish immediately to {{ site }}/plans.
        </p>
      </div>
      <div class="tb-head-actions">
        <a :href="`${site}/plans`" target="_blank" rel="noopener" class="btn btn-secondary">
          <ExternalLink :size="15" /> View /plans
        </a>
        <button type="button" class="btn btn-primary" @click="start(null)">
          <Plus :size="15" /> New plan
        </button>
        <button type="button" class="btn btn-secondary" @click="start(null, true)"><Plus :size="15" /> New HomeNet package</button>
      </div>
    </div>

    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>
    <p v-if="loading && !plans.length" class="cms-muted">Loading plans…</p>

    <div class="tb-plan-grid">
      <article v-for="p in plans" :key="p.id" class="cms-card tb-plan-card">
        <div class="tb-plan-top">
          <div>
            <span class="tb-chip">{{ p.dataLabel }}</span>
            <span v-if="p.kind === 'topup'" class="tb-chip">Top-up</span>
            <span v-else-if="p.kind === 'homenet'" class="tb-chip">HomeNet</span>
            <span v-else-if="p.coverage !== 'local'" class="tb-chip">{{ p.coverage === 'global' ? 'Global' : 'Regional' }}</span>
            <span v-if="p.popular" class="tb-chip pop">Most Popular</span>
          </div>
          <span :class="['tb-state', p.isActive ? 'live' : 'off']">{{ p.isActive ? 'Active' : 'Hidden' }}</span>
        </div>

        <h2 class="tb-plan-name">{{ p.name }}</h2>
        <p class="cms-muted">{{ p.description }}</p>

        <div class="tb-plan-price">
          <strong>{{ money(p.priceCents) }}</strong>
          <span>{{ p.validityDays ? `/ ${p.validityDays} days` : '/ keeps the end date' }} · {{ p.dataLimitMb < 0 ? 'Unlimited' : `${p.dataLimitMb} MB` }}</span>
        </div>

        <ul class="tb-feat-list">
          <li v-for="f in p.features" :key="f">{{ f }}</li>
        </ul>

        <p v-for="b in [boughtAs(p)].filter((x) => x !== null)" :key="b.text" :class="b.ok ? 'cms-muted' : 'cms-field-error'"><NuxtLink to="/telebey/supplier">{{ b.text }}</NuxtLink></p>
        <div class="cms-actions">
          <span class="mono cms-muted">{{ p.code }}</span>
          <button type="button" class="btn btn-secondary btn-sm" @click="toggleActive(p)">
            {{ p.isActive ? 'Hide' : 'Publish' }}
          </button>
          <button type="button" class="cms-icon-btn" title="Edit" @click="start(p)"><Pencil :size="16" /></button>
          <button type="button" class="cms-icon-btn" title="Delete" @click="deleting = p"><Trash2 :size="16" /></button>
        </div>
      </article>
    </div>

    <AppModal :open="open" size="lg" :title="editing ? `Edit ${editing.name}` : form.kind === 'homenet' ? 'New HomeNet package' : 'New 5G Mobile Plan'" :busy="saving" @close="open = false">
      <form id="tb-plan-form" class="cms-form" @submit.prevent="save">
        <label class="cms-field w-half">
          <span class="cms-label">Plan Name <span class="req">*</span></span>
          <input v-model="form.name" required maxlength="80" class="form-input" placeholder="e.g. Unlimited Pro" />
        </label>
        <label class="cms-field w-half">
          <span class="cms-label">Plan Code</span>
          <input v-model="form.code" maxlength="60" class="form-input" placeholder="auto-generated if empty" />
        </label>
        <label class="cms-field w-third">
          <span class="cms-label">Price (USD) <span class="req">*</span></span>
          <input v-model.number="form.priceDollars" type="number" min="0" step="0.01" required class="form-input" />
        </label>
        <label class="cms-field w-third">
          <span class="cms-label">Data Badge Label <span class="req">*</span></span>
          <input v-model="form.dataLabel" required maxlength="32" class="form-input" placeholder="e.g. 20GB or Unlimited" />
        </label>
        <label class="cms-field w-third">
          <span class="cms-label">Data Limit (MB, -1 = Unlimited)</span>
          <input v-model.number="form.dataLimitMb" type="number" required class="form-input" />
        </label>
        <label class="cms-field w-half">
          <span class="cms-label">Validity (Days)</span>
          <input v-model.number="form.validityDays" type="number" :min="form.kind === 'topup' ? 0 : 1" required class="form-input" />
        </label>
        <label class="cms-field w-half">
          <span class="cms-label">Display Order</span>
          <input v-model.number="form.sortOrder" type="number" class="form-input" />
        </label>
        <label class="cms-field w-half">
          <span class="cms-label">Kind</span>
          <select v-model="form.kind" class="form-input"><option value="plan">Plan</option><option value="topup">Top-up for a line that runs</option><option value="homenet">HomeNet, internet at home</option></select>
          <span v-if="form.kind === 'topup'" class="cms-muted">Use 0 days to add only data, or 0 MB to add only days.</span>
        </label>
        <label v-if="form.kind === 'homenet' || form.profileId" class="cms-field w-half">
          <span class="cms-label">Network profile</span>
          <select v-model="form.profileId" class="form-input" :required="form.kind === 'homenet'"><option value="" :disabled="form.kind === 'homenet'">{{ form.kind === 'homenet' ? 'Choose one' : 'None' }}</option><option v-for="p in profiles" :key="p.id" :value="p.id">{{ p.title }}</option></select>
          <span class="cms-hint"><template v-if="form.profileId">{{ speed(profiles.find((p) => p.id === form.profileId)) }}. </template><template v-if="form.kind === 'homenet'">The website shows this speed as the most people can get, so it has to be true. </template><NuxtLink to="/telebey/router">Change profiles</NuxtLink></span>
        </label>
        <label v-if="form.kind !== 'homenet'" class="cms-field w-half">
          <span class="cms-label">Coverage</span>
          <select v-model="form.coverage" class="form-input"><option value="local">Local</option><option value="regional">Regional</option><option value="global">Global</option></select>
        </label>
        <label v-if="form.kind !== 'homenet'" class="cms-field w-full">
          <span class="cms-label">Countries it works in, separated by commas</span>
          <input v-model="form.countriesText" class="form-input" placeholder="e.g. Spain, France, Italy" />
        </label>
        <p v-if="form.kind !== 'homenet'" class="cms-hint w-full">Telebey finds the package at your suppliers by itself: with this data and these days, in every country above, and for less than this price. You see it on the page <NuxtLink to="/telebey/supplier">Suppliers</NuxtLink>, where you can also pick another one.</p>
        <label class="cms-field w-full">
          <span class="cms-label">Description</span>
          <input v-model="form.description" maxlength="240" class="form-input" />
        </label>
        <label class="cms-field w-full">
          <span class="cms-label">Features (one per line)</span>
          <textarea v-model="form.featuresText" rows="5" class="form-input" />
        </label>
        <label class="cms-check-row w-half">
          <input v-model="form.popular" type="checkbox" /> Highlight as Most Popular
        </label>
        <label class="cms-check-row w-half">
          <input v-model="form.isActive" type="checkbox" /> Active (visible on Telebey {{ form.kind === 'homenet' ? '/homenet' : '/plans' }})
        </label>
      </form>
      <template #footer>
        <span v-if="formError" class="cms-field-error" role="alert">{{ formError }}</span>
        <button type="button" class="btn btn-secondary" :disabled="saving" @click="open = false">Cancel</button>
        <button type="submit" form="tb-plan-form" class="btn btn-primary" :disabled="saving">
          {{ saving ? 'Saving…' : 'Save Plan' }}
        </button>
      </template>
    </AppModal>

    <ConfirmDialog
      :is-open="!!deleting"
      danger
      :title="`Delete ${deleting?.name}?`"
      message="This removes the plan from Telebey ApiGate and /plans."
      confirm-label="Delete"
      @confirm="removeConfirmed"
      @cancel="deleting = null"
    />
  </div>
</template>

<style scoped>
.tb-head-actions { display: flex; gap: 0.6rem; flex-wrap: wrap; }
.tb-plan-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 1rem; }
.tb-plan-card { display: flex; flex-direction: column; gap: 0.7rem; }
.tb-plan-top { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; }
.tb-chip { display: inline-block; padding: 0.18rem 0.6rem; border-radius: 999px; background: #f1f5f9; font-size: 0.76rem; font-weight: 700; margin-right: 0.35rem; }
.tb-chip.pop { background: #111827; color: #fff; }
.tb-state { font-size: 0.75rem; font-weight: 700; padding: 0.18rem 0.55rem; border-radius: 999px; }
.tb-state.live { background: #dcfce7; color: #166534; }
.tb-state.off { background: #f3f4f6; color: #4b5563; }
.tb-plan-name { margin: 0; font-size: 1.2rem; }
.tb-plan-price { display: flex; align-items: baseline; gap: 0.4rem; padding: 0.6rem 0; border-top: 1px dashed var(--color-border, #e5e7eb); border-bottom: 1px dashed var(--color-border, #e5e7eb); }
.tb-plan-price strong { font-size: 1.6rem; }
.tb-plan-price span { font-size: 0.82rem; color: var(--color-text-muted, #64748b); }
.tb-feat-list { margin: 0; padding-left: 1.1rem; font-size: 0.86rem; display: grid; gap: 0.3rem; flex: 1; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.78rem; margin-right: auto; }
</style>
