<script setup lang="ts">
import { Ban, CheckCircle2, Plus, Smartphone, Trash2 } from 'lucide-vue-next';

useHead({ title: 'Telebey SIM & eSIM Manager' });

interface ApiSim {
  id: string;
  userEmail: string;
  userName: string;
  iccid: string;
  imsi: string;
  msisdn: string;
  status: 'active' | 'blocked' | 'pending';
  dataUsedMb: number;
  planId: string | null;
  planName: string | null;
  planDataLimitMb: number | null;
  apn: string;
  createdAt: string;
}

interface ApiPlan {
  id: string;
  name: string;
  dataLabel: string;
}

const { problem } = useTelebey();
const sims = ref<ApiSim[]>([]);
const plans = ref<ApiPlan[]>([]);
const loading = ref(true);
const error = ref('');
const notice = ref('');

const open = ref(false);
const saving = ref(false);
const formError = ref('');
const deleting = ref<ApiSim | null>(null);

const form = ref({
  iccid: '',
  imsi: '',
  msisdn: '',
  planId: 'plan-starter',
  apn: 'internet',
  userEmail: '',
  userName: '',
});

async function load() {
  loading.value = true;
  try {
    const [simRes, planRes] = await Promise.all([
      $fetch<{ items: ApiSim[] }>('/api/telebey/sims'),
      $fetch<{ items: ApiPlan[] }>('/api/telebey/plans', { query: { all: '1' } }),
    ]);
    sims.value = simRes.items;
    plans.value = planRes.items;
    if (!form.value.planId && plans.value[0]) form.value.planId = plans.value[0].id;
    error.value = '';
  } catch (e) {
    error.value = problem(e);
  } finally {
    loading.value = false;
  }
}

function openNew() {
  const randTail = String(Math.floor(100000 + Math.random() * 899999));
  form.value = {
    iccid: `89010010100000${randTail}`,
    imsi: `001010000${randTail}`,
    msisdn: `97150${randTail}`,
    planId: plans.value[0]?.id ?? 'plan-starter',
    apn: 'internet',
    userEmail: '',
    userName: '',
  };
  formError.value = '';
  open.value = true;
}

async function activate() {
  saving.value = true;
  formError.value = '';
  try {
    await $fetch('/api/telebey/sims', { method: 'POST', body: form.value });
    notice.value = `Activated eSIM ${form.value.iccid} and provisioned Open5GS subscriber ${form.value.imsi}.`;
    open.value = false;
    await load();
  } catch (e) {
    formError.value = problem(e);
  } finally {
    saving.value = false;
  }
}

async function toggleBlock(sim: ApiSim) {
  const nextStatus = sim.status === 'blocked' ? 'active' : 'blocked';
  try {
    await $fetch(`/api/telebey/sims/${sim.id}`, { method: 'PATCH', body: { status: nextStatus } });
    notice.value = `SIM ${sim.iccid} marked ${nextStatus} (synced to Open5GS core).`;
    await load();
  } catch (e) {
    error.value = problem(e);
  }
}

async function assignPlan(sim: ApiSim, planId: string) {
  try {
    await $fetch(`/api/telebey/sims/${sim.id}`, { method: 'PATCH', body: { planId: planId || null } });
    notice.value = `Updated plan on SIM ${sim.iccid}.`;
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
    await $fetch(`/api/telebey/sims/${target.id}`, { method: 'DELETE' });
    notice.value = `Deleted SIM ${target.iccid}.`;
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
        <h1 class="cms-title"><Smartphone :size="22" /> SIM &amp; eSIM Manager</h1>
        <p class="cms-desc">
          Activate SIM/eSIM cards, assign 5G plans, and block or restore lines. Status changes sync immediately with Open5GS.
        </p>
      </div>
      <button type="button" class="btn btn-primary" @click="openNew">
        <Plus :size="15" /> Provision eSIM
      </button>
    </div>

    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>
    <p v-if="loading && !sims.length" class="cms-muted">Loading SIM inventory…</p>

    <div class="cms-card tb-table-wrap">
      <table class="tb-table">
        <thead>
          <tr>
            <th>ICCID / IMSI</th>
            <th>Subscriber</th>
            <th>Plan</th>
            <th>Usage / APN</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="s in sims" :key="s.id">
            <td>
              <div class="mono"><strong>{{ s.iccid }}</strong></div>
              <div class="mono cms-muted">IMSI {{ s.imsi }} {{ s.msisdn ? `· +${s.msisdn}` : '' }}</div>
            </td>
            <td>
              <div>{{ s.userName || 'Unassigned' }}</div>
              <div class="cms-muted">{{ s.userEmail || '—' }}</div>
            </td>
            <td>
              <select
                class="form-input tb-inline-select"
                :value="s.planId || ''"
                @change="assignPlan(s, ($event.target as HTMLSelectElement).value)"
              >
                <option value="">No plan</option>
                <option v-for="p in plans" :key="p.id" :value="p.id">{{ p.name }} ({{ p.dataLabel }})</option>
              </select>
            </td>
            <td>
              <div>{{ (s.dataUsedMb / 1024).toFixed(2) }} GB used</div>
              <div class="mono cms-muted">APN {{ s.apn }}</div>
            </td>
            <td>
              <span :class="['tb-badge', s.status]">{{ s.status }}</span>
            </td>
            <td>
              <div class="tb-row-actions">
                <button type="button" class="btn btn-secondary btn-sm" @click="toggleBlock(s)">
                  <Ban v-if="s.status !== 'blocked'" :size="14" />
                  <CheckCircle2 v-else :size="14" />
                  {{ s.status === 'blocked' ? 'Unblock' : 'Block' }}
                </button>
                <button type="button" class="cms-icon-btn" title="Delete SIM" @click="deleting = s">
                  <Trash2 :size="16" />
                </button>
              </div>
            </td>
          </tr>
          <tr v-if="!loading && sims.length === 0">
            <td colspan="6" class="cms-muted">No SIM cards provisioned yet.</td>
          </tr>
        </tbody>
      </table>
    </div>

    <AppModal :open="open" size="lg" title="Provision & Activate eSIM" :busy="saving" @close="open = false">
      <form id="tb-sim-form" class="cms-form" @submit.prevent="activate">
        <label class="cms-field w-half">
          <span class="cms-label">ICCID (19–20 digits) <span class="req">*</span></span>
          <input v-model="form.iccid" required class="form-input mono" />
        </label>
        <label class="cms-field w-half">
          <span class="cms-label">IMSI (15 digits) <span class="req">*</span></span>
          <input v-model="form.imsi" required class="form-input mono" />
        </label>
        <label class="cms-field w-third">
          <span class="cms-label">MSISDN</span>
          <input v-model="form.msisdn" class="form-input mono" placeholder="e.g. 971501234567" />
        </label>
        <label class="cms-field w-third">
          <span class="cms-label">APN / DNN</span>
          <input v-model="form.apn" class="form-input mono" placeholder="internet" />
        </label>
        <label class="cms-field w-third">
          <span class="cms-label">Mobile Plan</span>
          <select v-model="form.planId" class="form-input">
            <option v-for="p in plans" :key="p.id" :value="p.id">{{ p.name }} ({{ p.dataLabel }})</option>
          </select>
        </label>
        <label class="cms-field w-half">
          <span class="cms-label">Customer Name</span>
          <input v-model="form.userName" class="form-input" placeholder="Optional" />
        </label>
        <label class="cms-field w-half">
          <span class="cms-label">Customer Email</span>
          <input v-model="form.userEmail" type="email" class="form-input" placeholder="Optional" />
        </label>
      </form>
      <template #footer>
        <span v-if="formError" class="cms-field-error" role="alert">{{ formError }}</span>
        <button type="button" class="btn btn-secondary" :disabled="saving" @click="open = false">Cancel</button>
        <button type="submit" form="tb-sim-form" class="btn btn-primary" :disabled="saving">
          {{ saving ? 'Provisioning…' : 'Activate eSIM & Provision Core' }}
        </button>
      </template>
    </AppModal>

    <ConfirmDialog
      :is-open="!!deleting"
      danger
      :title="`Delete SIM ${deleting?.iccid}?`"
      message="The SIM card record is deleted from ApiGate. The Open5GS subscriber can be managed separately under Router & 5G Core."
      confirm-label="Delete"
      @confirm="removeConfirmed"
      @cancel="deleting = null"
    />
  </div>
</template>

<style scoped>
.tb-table-wrap { overflow-x: auto; padding: 0; }
.tb-table { width: 100%; border-collapse: collapse; font-size: 0.86rem; }
.tb-table th, .tb-table td { text-align: left; padding: 0.8rem 0.9rem; border-bottom: 1px solid var(--color-border, #e5e7eb); vertical-align: middle; }
.tb-table th { font-size: 0.74rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--color-text-muted, #64748b); }
.tb-inline-select { max-width: 210px; padding: 0.35rem 0.55rem; font-size: 0.82rem; }
.tb-badge { display: inline-block; padding: 0.18rem 0.6rem; border-radius: 999px; font-size: 0.74rem; font-weight: 700; text-transform: uppercase; }
.tb-badge.active { background: #dcfce7; color: #166534; }
.tb-badge.blocked { background: #fee2e2; color: #b91c1c; }
.tb-badge.pending { background: #fef3c7; color: #92400e; }
.tb-row-actions { display: flex; align-items: center; gap: 0.4rem; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.8rem; }
</style>
