<script setup lang="ts">
import { Ban, CheckCircle2, Pencil, Power, Smartphone, Trash2, Undo2, Upload, UserPlus } from 'lucide-vue-next';

useHead({ title: 'Telebey SIMs' });

type Status = 'stock' | 'assigned' | 'pending' | 'active' | 'blocked';
interface ApiSim {
  id: string;
  userEmail: string;
  userName: string;
  iccid: string;
  imsi: string;
  msisdn: string;
  status: Status;
  simType: 'physical' | 'esim';
  orderId: string | null;
  expiresAt: string | null;
  dataUsedMb: number;
  planDataLimitMb: number | null;
  usageAt: string | null;
  usageSource: '' | 'admin' | 'supplier';
  planId: string | null;
  planName: string | null;
  apn: string;
}
interface ApiPlan { id: string; name: string; dataLabel: string; kind: 'plan' | 'topup' | 'homenet' }

const { problem, gb } = useTelebey();
const sims = ref<ApiSim[]>([]);
const plans = ref<ApiPlan[]>([]);
const loading = ref(true);
const error = ref('');
const notice = ref('');

const LABEL: Record<Status, string> = {
  stock: 'In stock',
  assigned: 'With customer',
  pending: 'Switch on now',
  active: 'Active',
  blocked: 'Blocked',
};
const isExpired = (s: ApiSim) => s.status === 'active' && !!s.expiresAt && Date.parse(s.expiresAt) < Date.now();

type Tab = 'all' | 'expired' | Status;
const tab = ref<Tab>('all');
const search = ref(String(useRoute().query.find ?? ''));
const tabs = computed(() => [
  { key: 'all' as Tab, label: 'All', count: sims.value.length },
  ...(['pending', 'stock', 'assigned', 'active'] as Status[]).map((k) => ({ key: k as Tab, label: LABEL[k], count: sims.value.filter((s) => s.status === k).length })),
  { key: 'expired' as Tab, label: 'Plan ended', count: sims.value.filter(isExpired).length },
  { key: 'blocked' as Tab, label: LABEL.blocked, count: sims.value.filter((s) => s.status === 'blocked').length },
]);
const LIMIT = 200;
const matching = computed(() => {
  const q = search.value.trim().toLowerCase();
  return sims.value.filter(
    (s) =>
      (tab.value === 'all' || (tab.value === 'expired' ? isExpired(s) : s.status === tab.value)) &&
      (!q || `${s.iccid} ${s.imsi} ${s.msisdn} ${s.userEmail} ${s.userName} ${s.orderId ?? ''}`.toLowerCase().includes(q)),
  );
});
const visible = computed(() => matching.value.slice(0, LIMIT));

async function load() {
  loading.value = true;
  try {
    const [simRes, planRes] = await Promise.all([
      $fetch<{ items: ApiSim[] }>('/api/telebey/sims'),
      $fetch<{ items: ApiPlan[] }>('/api/telebey/plans', { query: { all: '1' } }),
    ]);
    sims.value = simRes.items;
    plans.value = planRes.items.filter((p) => p.kind !== 'topup');
    error.value = '';
  } catch (e) {
    error.value = problem(e);
  } finally {
    loading.value = false;
  }
}

async function act(sim: ApiSim, action: string, done: string) {
  try {
    await $fetch(`/api/telebey/sims/${sim.id}`, { method: 'PATCH', body: { action } });
    notice.value = done;
    await load();
  } catch (e) {
    error.value = problem(e);
  }
}

// Import
const importing = ref(false);
const csv = ref('');
const csvType = ref<'physical' | 'esim'>('physical');
const saving = ref(false);
const formError = ref('');
const result = ref<{ added: number; ordersFilled: number; skipped: { row: number; reason: string }[] } | null>(null);

function openImport() {
  csv.value = '';
  result.value = null;
  formError.value = '';
  importing.value = true;
}
async function readFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (file) csv.value = await file.text();
}
async function runImport() {
  saving.value = true;
  formError.value = '';
  try {
    result.value = await $fetch('/api/telebey/sims', { method: 'POST', body: { csv: csv.value, simType: csvType.value } });
    await load();
  } catch (e) {
    formError.value = problem(e);
  } finally {
    saving.value = false;
  }
}

// Give to a customer, or edit
const target = ref<ApiSim | null>(null);
const mode = ref<'assign' | 'edit'>('edit');
const form = ref({ userEmail: '', userName: '', planId: '', msisdn: '', apn: '', usedGb: 0 });
function openForm(sim: ApiSim, m: 'assign' | 'edit') {
  mode.value = m;
  formError.value = '';
  form.value = {
    userEmail: '',
    userName: '',
    planId: sim.planId ?? (m === 'assign' ? (plans.value[0]?.id ?? '') : ''),
    msisdn: sim.msisdn,
    apn: sim.apn,
    usedGb: Number((sim.dataUsedMb / 1024).toFixed(2)),
  };
  target.value = sim;
}
async function saveForm() {
  if (!target.value) return;
  saving.value = true;
  formError.value = '';
  const f = form.value;
  const body =
    mode.value === 'assign'
      ? { action: 'assign', userEmail: f.userEmail, userName: f.userName, planId: f.planId }
      : { action: 'edit', planId: f.planId, msisdn: f.msisdn, apn: f.apn, dataUsedMb: Math.round(Number(f.usedGb) * 1024) };
  try {
    await $fetch(`/api/telebey/sims/${target.value.id}`, { method: 'PATCH', body });
    notice.value = mode.value === 'assign' ? `SIM given to ${f.userEmail}.` : 'Saved.';
    target.value = null;
    await load();
  } catch (e) {
    formError.value = problem(e);
  } finally {
    saving.value = false;
  }
}

const deleting = ref<ApiSim | null>(null);
async function removeConfirmed() {
  const sim = deleting.value;
  deleting.value = null;
  if (!sim) return;
  try {
    await $fetch(`/api/telebey/sims/${sim.id}`, { method: 'DELETE' });
    notice.value = `Deleted SIM ${sim.iccid}.`;
    await load();
  } catch (e) {
    error.value = problem(e);
  }
}

onMounted(() => {
  const wanted = String(useRoute().query.show ?? '');
  if (tabs.value.some((t) => t.key === wanted)) tab.value = wanted as Tab;
  load();
});
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><Smartphone :size="22" /> SIMs</h1>
        <p class="cms-desc">
          Import the list from your SIM supplier. Paid orders take SIMs from stock by themselves. When a customer asks to
          switch one on, turn it on with your supplier, then press Switch on here.
        </p>
      </div>
      <button type="button" class="btn btn-primary" @click="openImport"><Upload :size="15" /> Import SIMs</button>
    </div>

    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>

    <div class="tb-tabs">
      <button v-for="t in tabs" :key="t.key" type="button" :class="['btn btn-sm', tab === t.key ? 'btn-primary' : 'btn-secondary']" :aria-pressed="tab === t.key" @click="tab = t.key">
        {{ t.label }} ({{ t.count }})
      </button>
    </div>
    <input v-model="search" type="search" class="form-input" placeholder="Search by number, customer or order" aria-label="Search SIMs" style="margin-bottom: 1rem" />

    <div class="cms-card tb-table-wrap">
      <table class="tb-table">
        <thead>
          <tr><th>SIM</th><th>Customer</th><th>Plan</th><th>Status</th><th>Actions</th></tr>
        </thead>
        <tbody>
          <tr v-for="s in visible" :key="s.id">
            <td>
              <div class="mono"><strong>{{ s.iccid }}</strong> {{ s.simType === 'esim' ? 'eSIM' : '' }}</div>
              <div v-if="s.msisdn" class="mono cms-muted">+{{ s.msisdn }}</div>
              <div v-if="s.imsi" class="mono cms-muted">IMSI {{ s.imsi }}</div>
            </td>
            <td>
              <div>{{ s.userName || s.userEmail || '—' }}</div>
              <div v-if="s.userName" class="cms-muted">{{ s.userEmail }}</div>
              <div v-if="s.orderId" class="mono cms-muted">{{ s.orderId }}</div>
            </td>
            <td>
              <div>{{ s.planName || '—' }}</div>
              <div v-if="s.expiresAt" class="cms-muted">{{ isExpired(s) ? 'Ended' : 'Until' }} {{ new Date(s.expiresAt).toLocaleDateString() }}</div>
              <div v-if="s.usageAt || s.dataUsedMb" class="cms-muted">{{ gb(s.dataUsedMb) }}{{ (s.planDataLimitMb ?? -1) > 0 ? ` of ${gb(s.planDataLimitMb!)}` : '' }} GB used</div>
              <div v-if="s.usageAt" class="cms-muted">{{ s.usageSource === 'supplier' ? 'Supplier' : 'By hand' }}, {{ new Date(s.usageAt).toLocaleString() }}</div>
            </td>
            <td><span :class="['tb-badge', s.status]">{{ LABEL[s.status] }}</span></td>
            <td>
              <div class="tb-row-actions">
                <button v-if="s.status === 'stock'" type="button" class="btn btn-secondary btn-sm" @click="openForm(s, 'assign')"><UserPlus :size="14" /> Give to customer</button>
                <button v-if="s.status === 'pending' || s.status === 'assigned'" type="button" :class="['btn btn-sm', s.status === 'pending' ? 'btn-primary' : 'btn-secondary']" @click="act(s, 'switch-on', `SIM ${s.iccid} is active.`)"><Power :size="14" /> Switch on</button>
                <button v-if="s.status === 'active' || s.status === 'pending'" type="button" class="btn btn-secondary btn-sm" @click="act(s, 'block', `SIM ${s.iccid} is blocked here. Without a connected supplier, block it there too.`)"><Ban :size="14" /> Block</button>
                <button v-if="s.status === 'blocked'" type="button" class="btn btn-secondary btn-sm" @click="act(s, 'unblock', `SIM ${s.iccid} is unblocked here. Without a connected supplier, unblock it there too.`)"><CheckCircle2 :size="14" /> Unblock</button>
                <button v-if="s.status === 'assigned' && !s.orderId && s.simType === 'physical'" type="button" class="btn btn-secondary btn-sm" @click="act(s, 'restock', `SIM ${s.iccid} is back in stock.`)"><Undo2 :size="14" /> Back to stock</button>
                <button v-if="s.status !== 'stock'" type="button" class="cms-icon-btn" title="Edit SIM" aria-label="Edit SIM" @click="openForm(s, 'edit')"><Pencil :size="16" /></button>
                <button v-if="s.status === 'stock' || s.status === 'blocked'" type="button" class="cms-icon-btn" title="Delete SIM" aria-label="Delete SIM" @click="deleting = s"><Trash2 :size="16" /></button>
              </div>
            </td>
          </tr>
          <tr v-if="!visible.length">
            <td colspan="5" class="cms-muted">{{ loading ? 'Loading…' : sims.length ? 'No SIMs here.' : 'No SIMs yet. Import the list your supplier sent you.' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-if="matching.length > LIMIT" class="cms-muted">Showing the first {{ LIMIT }} of {{ matching.length }}. Search to narrow it down.</p>

    <AppModal :open="importing" size="lg" title="Import SIMs" :busy="saving" @close="importing = false">
      <div v-if="result" class="cms-form">
        <p>
          <strong>Added to stock: {{ result.added }}</strong>
          <template v-if="result.ordersFilled"> Waiting orders filled: {{ result.ordersFilled }}.</template>
        </p>
        <template v-if="result.skipped.length">
          <p>Rows skipped: {{ result.skipped.length }}</p>
          <ul><li v-for="s in result.skipped.slice(0, 50)" :key="s.row">Row {{ s.row }}: {{ s.reason }}</li></ul>
        </template>
      </div>
      <form v-else id="tb-import-form" class="cms-form" @submit.prevent="runImport">
        <label class="cms-field">
          <span class="cms-label">CSV file from your supplier</span>
          <input type="file" accept=".csv,.txt,text/csv,text/plain" class="form-input" @change="readFile" />
        </label>
        <label class="cms-field">
          <span class="cms-label">Or paste it</span>
          <textarea v-model="csv" rows="8" required class="form-input tb-import" placeholder="iccid,imsi,msisdn&#10;89XXXXXXXXXXXXXXXXX,424XXXXXXXXXXXX,971XXXXXXXXX"></textarea>
        </label>
        <label class="cms-field">
          <span class="cms-label">These are</span>
          <select v-model="csvType" class="form-input">
            <option value="physical">SIM cards</option>
            <option value="esim">eSIMs</option>
          </select>
        </label>
        <p class="cms-muted">
          The first row names the columns. Only iccid is required. Also read: imsi, msisdn, type, activation code (LPA:1$…, needed for eSIMs), apn, ki, opc.
        </p>
      </form>
      <template #footer>
        <span v-if="formError" class="cms-field-error" role="alert">{{ formError }}</span>
        <button type="button" class="btn btn-secondary" :disabled="saving" @click="importing = false">{{ result ? 'Done' : 'Cancel' }}</button>
        <button v-if="!result" type="submit" form="tb-import-form" class="btn btn-primary" :disabled="saving">{{ saving ? 'Importing…' : 'Import' }}</button>
      </template>
    </AppModal>

    <AppModal :open="!!target" size="lg" :title="mode === 'assign' ? 'Give SIM to a customer' : 'Edit SIM'" :busy="saving" @close="target = null">
      <form id="tb-sim-form" class="cms-form" @submit.prevent="saveForm">
        <template v-if="mode === 'assign'">
          <label class="cms-field w-half"><span class="cms-label">Customer email <span class="req">*</span></span><input v-model="form.userEmail" type="email" required class="form-input" /></label>
          <label class="cms-field w-half"><span class="cms-label">Customer name</span><input v-model="form.userName" class="form-input" /></label>
        </template>
        <label class="cms-field w-half">
          <span class="cms-label">Plan</span>
          <select v-model="form.planId" class="form-input" :required="mode === 'assign'">
            <option v-if="mode === 'edit'" value="">No plan</option>
            <option v-for="p in plans" :key="p.id" :value="p.id">{{ p.name }} ({{ p.dataLabel }})</option>
          </select>
        </label>
        <template v-if="mode === 'edit'">
          <label class="cms-field w-half"><span class="cms-label">Data used (GB)</span><input v-model="form.usedGb" type="number" min="0" step="0.01" class="form-input" /></label>
          <label class="cms-field w-half"><span class="cms-label">Phone number</span><input v-model="form.msisdn" class="form-input mono" /></label>
          <label class="cms-field w-half"><span class="cms-label">APN</span><input v-model="form.apn" class="form-input mono" /></label>
        </template>
        <p v-else class="cms-muted">For a SIM sold in person. The customer signs in with this email and switches it on.</p>
      </form>
      <template #footer>
        <span v-if="formError" class="cms-field-error" role="alert">{{ formError }}</span>
        <button type="button" class="btn btn-secondary" :disabled="saving" @click="target = null">Cancel</button>
        <button type="submit" form="tb-sim-form" class="btn btn-primary" :disabled="saving">{{ saving ? 'Saving…' : mode === 'assign' ? 'Give SIM' : 'Save' }}</button>
      </template>
    </AppModal>

    <ConfirmDialog
      :is-open="!!deleting"
      danger
      :title="`Delete SIM ${deleting?.iccid}?`"
      message="The SIM is removed from Telebey. This doesn’t cancel it with your supplier."
      confirm-label="Delete"
      @confirm="removeConfirmed"
      @cancel="deleting = null"
    />
  </div>
</template>

<style scoped>
.cms-form > :not(.w-half) { grid-column: 1 / -1; }
.tb-table-wrap { overflow-x: auto; padding: 0; }
.tb-table { width: 100%; border-collapse: collapse; font-size: 0.86rem; }
.tb-table th, .tb-table td { text-align: left; padding: 0.8rem 0.9rem; border-bottom: 1px solid var(--color-border, #e5e7eb); vertical-align: middle; }
.tb-table th { font-size: 0.74rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--color-text-muted, #64748b); }
.tb-inline-select { max-width: 210px; padding: 0.35rem 0.55rem; font-size: 0.82rem; }
.tb-badge { display: inline-block; padding: 0.18rem 0.6rem; border-radius: 999px; font-size: 0.74rem; font-weight: 700; text-transform: uppercase; }
.tb-tabs { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 1rem; }
.tb-import { width: 100%; font-family: ui-monospace, Menlo, monospace; font-size: 0.8rem; }
.tb-head-actions { display: flex; gap: 0.6rem; flex-wrap: wrap; }
.tb-badge.active { background: #dcfce7; color: #166534; }
.tb-badge.blocked { background: #fee2e2; color: #b91c1c; }
.tb-badge.stock { background: #e2e8f0; color: #334155; }
.tb-badge.assigned { background: #dbeafe; color: #1e40af; }
.tb-badge.pending { background: #fef3c7; color: #92400e; }
.tb-row-actions { display: flex; align-items: center; gap: 0.4rem; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.8rem; }
</style>
