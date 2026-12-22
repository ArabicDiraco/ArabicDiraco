<script setup lang="ts">
import { Pencil, Plus, Trash2, UserCheck } from 'lucide-vue-next';

useHead({ title: 'HomeNet Agents' });

const ARABIC = ['name', 'agency', 'role', 'city', 'bio'] as const;
type ArabicField = (typeof ARABIC)[number];
interface HomeNetAgent {
  id: string;
  name: string;
  agency: string;
  role: string;
  phone: string;
  email: string;
  city: string;
  bio: string;
  avatarUrl: string;
  rating: number;
  licenceNo?: string;
  verified: boolean;
  profileId?: string | null;
  listingsCount?: number;
  ar: Partial<Record<ArabicField, string>>;
}

const { photo, problem } = useHomeNet();
const agents = ref<HomeNetAgent[]>([]);
const loading = ref(true);
const error = ref('');
const notice = ref('');

const blank = () => ({
  name: '', agency: 'HomeNet', role: 'Property Advisor', phone: '', email: '', city: 'Dubai', bio: '', photo: [] as string[],
  rating: 0, licenceNo: '', verified: true, ar: { name: '', agency: '', role: '', city: '', bio: '' } as Record<ArabicField, string>,
});
const form = ref(blank());
const editing = ref<HomeNetAgent | null>(null);
const open = ref(false);
const saving = ref(false);
const uploading = ref(false);
const formError = ref('');
const asking = ref<{ agent: HomeNetAgent; what: 'approve' | 'delete' } | null>(null);

async function load() {
  try {
    const { items } = await $fetch<{ items: HomeNetAgent[] }>('/api/homenet/agents', { query: { all: '1' } });
    agents.value = items.sort((a, b) => Number(a.verified) - Number(b.verified));
    error.value = '';
  } catch (e) {
    error.value = problem(e);
  } finally {
    loading.value = false;
  }
}

function start(a: HomeNetAgent | null) {
  editing.value = a;
  form.value = a
    ? {
        name: a.name, agency: a.agency, role: a.role, phone: a.phone, email: a.email, city: a.city, bio: a.bio,
        photo: a.avatarUrl ? [a.avatarUrl] : [], rating: a.rating, licenceNo: a.licenceNo ?? '', verified: a.verified,
        ar: Object.fromEntries(ARABIC.map((k) => [k, a.ar[k] ?? ''])) as Record<ArabicField, string>,
      }
    : blank();
  formError.value = '';
  open.value = true;
}

async function save() {
  saving.value = true;
  formError.value = '';
  const { photo: photos, ...rest } = form.value;
  const body = { ...rest, ...(photos[0] ? { avatarUrl: photos[0] } : editing.value ? { avatarUrl: '' } : {}) };
  try {
    if (editing.value) await $fetch(`/api/homenet/agents/${editing.value.id}`, { method: 'PATCH', body });
    else await $fetch('/api/homenet/agents', { method: 'POST', body });
    notice.value = `${rest.name} is saved.`;
    open.value = false;
    await load();
  } catch (e) {
    formError.value = problem(e);
  } finally {
    saving.value = false;
  }
}

async function run(request: () => Promise<unknown>, done: string) {
  try {
    await request();
    notice.value = done;
    await load();
  } catch (e) {
    error.value = problem(e);
  }
}
const setVerified = (a: HomeNetAgent, verified: boolean) =>
  run(() => $fetch(`/api/homenet/agents/${a.id}`, { method: 'PATCH', body: { verified } }), `${a.name} is ${verified ? 'approved' : 'no longer shown'}.`);
function confirmed() {
  const ask = asking.value;
  asking.value = null;
  if (!ask) return;
  if (ask.what === 'approve') return setVerified(ask.agent, true);
  return run(() => $fetch(`/api/homenet/agents/${ask.agent.id}`, { method: 'DELETE' }), `${ask.agent.name} is removed.`);
}

onMounted(load);
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><UserCheck :size="22" /> HomeNet Agents</h1>
        <p class="cms-desc">Only approved agents are shown on HomeNet. Check the RERA licence before you approve someone.</p>
      </div>
      <button type="button" class="btn btn-primary" @click="start(null)"><Plus :size="15" /> New agent</button>
    </div>
    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>
    <p v-if="loading" class="cms-muted">Loading…</p>

    <div class="ha-grid">
      <article v-for="a in agents" :key="a.id" class="cms-card">
        <div class="ha-top">
          <img :src="photo(a.avatarUrl)" alt="" />
          <div>
            <strong>{{ a.name }}</strong>
            <p class="cms-muted">{{ a.role }}, {{ a.agency }}</p>
            <p class="cms-muted">RERA licence: {{ a.licenceNo || 'not given' }}</p>
          </div>
        </div>
        <p class="cms-muted">{{ [`${a.listingsCount ?? 0} active listings`, a.phone, a.email].filter(Boolean).join(' · ') }}</p>
        <div class="cms-actions">
          <span :class="['ha-state', { waiting: !a.verified }]">{{ a.verified ? 'Approved' : 'Waiting for approval' }}</span>
          <button type="button" class="btn btn-secondary btn-sm" @click="a.verified ? setVerified(a, false) : (asking = { agent: a, what: 'approve' })">{{ a.verified ? 'Withdraw' : 'Approve' }}</button>
          <button type="button" class="cms-icon-btn" :aria-label="`Edit ${a.name}`" title="Edit" @click="start(a)"><Pencil :size="16" /></button>
          <button type="button" class="cms-icon-btn" :aria-label="`Delete ${a.name}`" title="Delete" @click="asking = { agent: a, what: 'delete' }"><Trash2 :size="16" /></button>
        </div>
      </article>
    </div>

    <AppModal :open="open" size="lg" :title="editing ? 'Edit agent' : 'New agent'" :description="editing?.profileId ? 'This agent has a HomeNet account and can also change their own profile.' : undefined" :busy="saving || uploading" @close="open = false">
      <form id="ha-form" class="cms-form" @submit.prevent="save">
        <HomenetPhotoField v-model="form.photo" :max="1" label="Photo" class="w-full" @busy="uploading = $event" />
        <label class="cms-field w-half"><span class="cms-label">Name <span class="req">*</span></span><input v-model="form.name" required maxlength="80" class="form-input" /></label>
        <label class="cms-field w-half"><span class="cms-label">Agency <span class="req">*</span></span><input v-model="form.agency" required maxlength="120" class="form-input" /></label>
        <label class="cms-field w-third"><span class="cms-label">Job title</span><input v-model="form.role" maxlength="80" class="form-input" /></label>
        <label class="cms-field w-third"><span class="cms-label">City</span><input v-model="form.city" maxlength="80" class="form-input" /></label>
        <label class="cms-field w-third"><span class="cms-label">RERA licence</span><input v-model="form.licenceNo" maxlength="60" class="form-input" /></label>
        <label class="cms-field w-third"><span class="cms-label">Phone</span><input v-model="form.phone" maxlength="40" class="form-input" /></label>
        <label class="cms-field w-third"><span class="cms-label">Email</span><input v-model="form.email" type="email" maxlength="160" class="form-input" /></label>
        <label class="cms-field w-third"><span class="cms-label">Rating, 0 to 5</span><input v-model.number="form.rating" type="number" min="0" max="5" step="0.1" required class="form-input" /></label>
        <label class="cms-field w-full"><span class="cms-label">About</span><textarea v-model="form.bio" rows="4" maxlength="4000" class="form-input" /></label>
        <label class="cms-check-row w-full"><input v-model="form.verified" type="checkbox" /> Approved: show on HomeNet</label>
        <fieldset class="cms-group w-full">
          <legend class="cms-label">Arabic page</legend>
          <span class="cms-hint">Empty fields show the text above.</span>
          <div class="cms-form">
            <label class="cms-field w-half"><span class="cms-label">Name</span><input v-model="form.ar.name" dir="rtl" lang="ar" class="form-input" /></label>
            <label class="cms-field w-half"><span class="cms-label">Agency</span><input v-model="form.ar.agency" dir="rtl" lang="ar" class="form-input" /></label>
            <label class="cms-field w-half"><span class="cms-label">Job title</span><input v-model="form.ar.role" dir="rtl" lang="ar" class="form-input" /></label>
            <label class="cms-field w-half"><span class="cms-label">City</span><input v-model="form.ar.city" dir="rtl" lang="ar" class="form-input" /></label>
            <label class="cms-field w-full"><span class="cms-label">About</span><textarea v-model="form.ar.bio" dir="rtl" lang="ar" rows="4" class="form-input" /></label>
          </div>
        </fieldset>
      </form>
      <template #footer>
        <span v-if="formError" class="cms-field-error ha-form-error" role="alert">{{ formError }}</span>
        <button type="button" class="btn btn-secondary" :disabled="saving" @click="open = false">Cancel</button>
        <button type="submit" form="ha-form" class="btn btn-primary" :disabled="saving || uploading">{{ saving ? 'Saving…' : 'Save' }}</button>
      </template>
    </AppModal>

    <ConfirmDialog
      :is-open="!!asking"
      :danger="asking?.what === 'delete'"
      :title="asking?.what === 'delete' ? `Remove ${asking?.agent.name}?` : `Approve ${asking?.agent.name}?`"
      :message="asking?.what === 'delete' ? 'The agent page is removed for good. Their listings stay, without an agent.' : `Check the RERA licence first: ${asking?.agent.licenceNo || 'none given'}.`"
      :confirm-label="asking?.what === 'delete' ? 'Remove' : 'Approve'"
      @confirm="confirmed"
      @cancel="asking = null"
    />
  </div>
</template>

<style scoped>
.ha-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(19rem, 1fr)); gap: 1rem; }
.ha-top { display: flex; gap: 0.875rem; align-items: center; }
.ha-top img { width: 3.5rem; height: 3.5rem; border-radius: 999px; object-fit: cover; background: var(--secondary); }
.ha-state { margin-right: auto; font-size: 0.8125rem; font-weight: 600; color: var(--success); }
.ha-state.waiting { color: var(--warning-foreground); }
.ha-form-error { margin-right: auto; }
</style>
