<script setup lang="ts">
import { Ban, CheckCircle2, Cpu, Dices, Eye, Pencil, Plus, Trash2 } from 'lucide-vue-next';

useHead({ title: 'Telebey Router & Open5GS 5G Core' });

interface Open5gsSubscriber {
  imsi: string;
  msisdn: string;
  subscriberStatus: number; // 0 = Granted, 1 = Barred
  hasKeys: boolean;
  amf: string;
  ambrDlValue: number;
  ambrDlUnit: number;
  ambrUlValue: number;
  ambrUlUnit: number;
  sliceSst: number;
  sliceSd: string;
  apn: string;
  sessionType: number;
  qosIndex: number;
  arpPriority: number;
  profileName: string;
  updatedAt: string;
}

interface Open5gsProfile {
  id: string;
  title: string;
  apn: string;
  sliceSst: number;
  sliceSd: string;
  qosIndex: number;
  arpPriority: number;
  ambrDlValue: number;
  ambrDlUnit: number;
  ambrUlValue: number;
  ambrUlUnit: number;
  subscriberStatus: number;
}

const { problem, ambrUnitLabel, sstLabel, randomHex32 } = useTelebey();
const tab = ref<'subscribers' | 'profiles'>('subscribers');
const subscribers = ref<Open5gsSubscriber[]>([]);
const profiles = ref<Open5gsProfile[]>([]);
const loading = ref(true);
const error = ref('');
const notice = ref('');

// Subscriber modal
const subOpen = ref(false);
const subSaving = ref(false);
const subError = ref('');
const editingImsi = ref<string | null>(null);
const deletingSub = ref<Open5gsSubscriber | null>(null);

const blankSub = () => ({
  imsi: `001010000${String(Math.floor(100000 + Math.random() * 899999))}`,
  msisdn: '',
  subscriberStatus: 0,
  k: '',
  opc: '',
  amf: '8000',
  ambrDlValue: 1,
  ambrDlUnit: 3,
  ambrUlValue: 1,
  ambrUlUnit: 3,
  sliceSst: 1,
  sliceSd: '',
  apn: 'internet',
  sessionType: 3,
  qosIndex: 9,
  arpPriority: 8,
  profileName: '5G Standard eMBB',
});

const subForm = ref(blankSub());

// Profile modal
const profOpen = ref(false);
const profSaving = ref(false);
const profError = ref('');
const deletingProf = ref<Open5gsProfile | null>(null);

const profForm = ref({
  title: '',
  apn: 'internet',
  sliceSst: 1,
  sliceSd: '',
  qosIndex: 9,
  arpPriority: 8,
  ambrDlValue: 1,
  ambrDlUnit: 3,
  ambrUlValue: 1,
  ambrUlUnit: 3,
});

async function load() {
  loading.value = true;
  try {
    const [sRes, pRes] = await Promise.all([
      $fetch<{ items: Open5gsSubscriber[] }>('/api/telebey/subscribers'),
      $fetch<{ items: Open5gsProfile[] }>('/api/telebey/profiles'),
    ]);
    subscribers.value = sRes.items;
    profiles.value = pRes.items;
    error.value = '';
  } catch (e) {
    error.value = problem(e);
  } finally {
    loading.value = false;
  }
}

function startSub(s: Open5gsSubscriber | null) {
  editingImsi.value = s ? s.imsi : null;
  subForm.value = s ? { ...s, k: '', opc: '' } : blankSub();
  subError.value = '';
  subOpen.value = true;
}

function applyProfileToForm(profileId: string) {
  const p = profiles.value.find((x) => x.id === profileId);
  if (!p) return;
  subForm.value.apn = p.apn;
  subForm.value.sliceSst = p.sliceSst;
  subForm.value.sliceSd = p.sliceSd;
  subForm.value.qosIndex = p.qosIndex;
  subForm.value.arpPriority = p.arpPriority;
  subForm.value.ambrDlValue = p.ambrDlValue;
  subForm.value.ambrDlUnit = p.ambrDlUnit;
  subForm.value.ambrUlValue = p.ambrUlValue;
  subForm.value.ambrUlUnit = p.ambrUlUnit;
  subForm.value.profileName = p.title;
}

async function saveSub() {
  subSaving.value = true;
  subError.value = '';
  try {
    if (editingImsi.value) {
      await $fetch(`/api/telebey/subscribers/${editingImsi.value}`, { method: 'PATCH', body: subForm.value });
      notice.value = `Updated Open5GS subscriber ${editingImsi.value}.`;
    } else {
      await $fetch('/api/telebey/subscribers', { method: 'POST', body: subForm.value });
      notice.value = `Provisioned Open5GS subscriber ${subForm.value.imsi}.`;
    }
    subOpen.value = false;
    await load();
  } catch (e) {
    subError.value = problem(e);
  } finally {
    subSaving.value = false;
  }
}

/** The secret keys, only for as long as the window is open. */
const keys = ref<{ imsi: string; k: string; opc: string } | null>(null);
async function showKeys(imsi: string) {
  error.value = '';
  try {
    keys.value = { imsi, ...(await $fetch<{ k: string; opc: string }>(`/api/telebey/subscribers/${imsi}/keys`, { method: 'POST' })) };
  } catch (e) {
    error.value = problem(e);
  }
}

async function toggleBar(s: Open5gsSubscriber) {
  const next = s.subscriberStatus === 0 ? 1 : 0;
  try {
    await $fetch(`/api/telebey/subscribers/${s.imsi}`, { method: 'PATCH', body: { subscriberStatus: next } });
    notice.value = `IMSI ${s.imsi} is now ${next === 0 ? 'Service Granted' : 'Barred'}.`;
    await load();
  } catch (e) {
    error.value = problem(e);
  }
}

async function deleteSubConfirmed() {
  const target = deletingSub.value;
  deletingSub.value = null;
  if (!target) return;
  try {
    await $fetch(`/api/telebey/subscribers/${target.imsi}`, { method: 'DELETE' });
    notice.value = `Deleted subscriber ${target.imsi}.`;
    await load();
  } catch (e) {
    error.value = problem(e);
  }
}

function openNewProfile() {
  profForm.value = {
    title: '',
    apn: 'internet',
    sliceSst: 1,
    sliceSd: '',
    qosIndex: 9,
    arpPriority: 8,
    ambrDlValue: 1,
    ambrDlUnit: 3,
    ambrUlValue: 1,
    ambrUlUnit: 3,
  };
  profError.value = '';
  profOpen.value = true;
}

async function saveProfile() {
  profSaving.value = true;
  profError.value = '';
  try {
    await $fetch('/api/telebey/profiles', { method: 'POST', body: profForm.value });
    notice.value = `Created Open5GS profile ${profForm.value.title}.`;
    profOpen.value = false;
    await load();
  } catch (e) {
    profError.value = problem(e);
  } finally {
    profSaving.value = false;
  }
}

async function deleteProfConfirmed() {
  const target = deletingProf.value;
  deletingProf.value = null;
  if (!target) return;
  try {
    await $fetch(`/api/telebey/profiles/${target.id}`, { method: 'DELETE' });
    notice.value = `Deleted profile ${target.title}.`;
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
        <h1 class="cms-title"><Cpu :size="22" /> Router &amp; Open5GS 5G Core</h1>
        <p class="cms-desc">
          Integrated TelebeyISP/isp.router-dashboard control plane for Open5GS Subscribers, USIM keys (K/OPc/AMF), Slices, QoS, and Profiles.
        </p>
      </div>
      <div class="tb-head-actions">
        <button v-if="tab === 'subscribers'" type="button" class="btn btn-primary" @click="startSub(null)">
          <Plus :size="15" /> Add Subscriber
        </button>
        <button v-else type="button" class="btn btn-primary" @click="openNewProfile">
          <Plus :size="15" /> New Profile
        </button>
      </div>
    </div>

    <div class="tb-tabs">
      <button type="button" :class="['tb-tab', { active: tab === 'subscribers' }]" @click="tab = 'subscribers'">
        Subscribers ({{ subscribers.length }})
      </button>
      <button type="button" :class="['tb-tab', { active: tab === 'profiles' }]" @click="tab = 'profiles'">
        5G Core Profiles ({{ profiles.length }})
      </button>
    </div>

    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>
    <p v-if="loading && !subscribers.length" class="cms-muted">Loading Open5GS database…</p>

    <div v-if="tab === 'subscribers'" class="cms-card tb-table-wrap">
      <table class="tb-table">
        <thead>
          <tr>
            <th>IMSI / MSISDN</th>
            <th>USIM Security (K / OPc / AMF)</th>
            <th>Slice &amp; APN</th>
            <th>AMBR &amp; 5QI QoS</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="s in subscribers" :key="s.imsi">
            <td>
              <div class="mono"><strong>{{ s.imsi }}</strong></div>
              <div class="cms-muted">{{ s.msisdn ? `MSISDN ${s.msisdn}` : 'No MSISDN' }} · {{ s.profileName || 'Custom' }}</div>
            </td>
            <td class="mono">
              <button v-if="s.hasKeys" type="button" class="btn btn-secondary btn-sm" @click="showKeys(s.imsi)"><Eye :size="14" /> Show K and OPc</button>
              <span v-else class="cms-badge danger">No keys</span>
              <div class="cms-muted">AMF {{ s.amf }}</div>
            </td>
            <td>
              <div>{{ sstLabel(s.sliceSst) }} {{ s.sliceSd ? `(SD ${s.sliceSd})` : '' }}</div>
              <div class="mono cms-muted">APN {{ s.apn }}</div>
            </td>
            <td>
              <div>DL {{ s.ambrDlValue }} {{ ambrUnitLabel(s.ambrDlUnit) }} / UL {{ s.ambrUlValue }} {{ ambrUnitLabel(s.ambrUlUnit) }}</div>
              <div class="cms-muted">5QI {{ s.qosIndex }} · ARP {{ s.arpPriority }}</div>
            </td>
            <td>
              <span :class="['tb-badge', s.subscriberStatus === 0 ? 'granted' : 'barred']">
                {{ s.subscriberStatus === 0 ? 'Granted' : 'Barred' }}
              </span>
            </td>
            <td>
              <div class="tb-row-actions">
                <button type="button" class="btn btn-secondary btn-sm" @click="toggleBar(s)">
                  <Ban v-if="s.subscriberStatus === 0" :size="14" />
                  <CheckCircle2 v-else :size="14" />
                  {{ s.subscriberStatus === 0 ? 'Bar' : 'Grant' }}
                </button>
                <button type="button" class="cms-icon-btn" title="Edit subscriber" @click="startSub(s)"><Pencil :size="16" /></button>
                <button type="button" class="cms-icon-btn" title="Delete subscriber" @click="deletingSub = s"><Trash2 :size="16" /></button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-else class="tb-prof-grid">
      <article v-for="p in profiles" :key="p.id" class="cms-card tb-prof-card">
        <div class="tb-prof-top">
          <strong>{{ p.title }}</strong>
          <button type="button" class="cms-icon-btn" title="Delete profile" @click="deletingProf = p">
            <Trash2 :size="16" />
          </button>
        </div>
        <div class="tb-prof-meta">
          <span>APN: <code>{{ p.apn }}</code></span>
          <span>Slice: {{ sstLabel(p.sliceSst) }} {{ p.sliceSd ? `· SD ${p.sliceSd}` : '' }}</span>
          <span>5QI / QCI: {{ p.qosIndex }} (ARP {{ p.arpPriority }})</span>
          <span>AMBR: DL {{ p.ambrDlValue }} {{ ambrUnitLabel(p.ambrDlUnit) }} / UL {{ p.ambrUlValue }} {{ ambrUnitLabel(p.ambrUlUnit) }}</span>
        </div>
      </article>
    </div>

    <AppModal :open="subOpen" size="lg" :title="editingImsi ? `Edit Subscriber ${editingImsi}` : 'Add Open5GS Subscriber'" :busy="subSaving" @close="subOpen = false">
      <form id="tb-sub-form" class="cms-form" @submit.prevent="saveSub">
        <label class="cms-field w-full" v-if="profiles.length > 0">
          <span class="cms-label">Apply 5G Core Profile Template</span>
          <select class="form-input" @change="applyProfileToForm(($event.target as HTMLSelectElement).value)">
            <option value="">Choose a profile to prefill QoS / Slice / AMBR…</option>
            <option v-for="p in profiles" :key="p.id" :value="p.id">{{ p.title }} (APN {{ p.apn }}, 5QI {{ p.qosIndex }})</option>
          </select>
        </label>
        <label class="cms-field w-half">
          <span class="cms-label">IMSI (15 digits) <span class="req">*</span></span>
          <input v-model="subForm.imsi" :disabled="!!editingImsi" required class="form-input mono" />
        </label>
        <label class="cms-field w-half">
          <span class="cms-label">MSISDN</span>
          <input v-model="subForm.msisdn" class="form-input mono" placeholder="e.g. 1234567890" />
        </label>
        <label class="cms-field w-half">
          <span class="cms-label">Subscriber Key (K · 32 hex)</span>
          <div class="tb-key-row">
            <input v-model="subForm.k" maxlength="32" pattern="[0-9A-Fa-f]{32}" autocomplete="off" class="form-input mono" :placeholder="editingImsi ? 'Stays as it is' : 'Empty makes a new one'" />
            <button type="button" class="btn btn-secondary btn-sm" title="Generate K" @click="subForm.k = randomHex32()"><Dices :size="14" /></button>
          </div>
        </label>
        <label class="cms-field w-half">
          <span class="cms-label">Operator Key (OPc · 32 hex)</span>
          <div class="tb-key-row">
            <input v-model="subForm.opc" maxlength="32" pattern="[0-9A-Fa-f]{32}" autocomplete="off" class="form-input mono" :placeholder="editingImsi ? 'Stays as it is' : 'Empty makes a new one'" />
            <button type="button" class="btn btn-secondary btn-sm" title="Generate OPc" @click="subForm.opc = randomHex32()"><Dices :size="14" /></button>
          </div>
        </label>
        <label class="cms-field w-third">
          <span class="cms-label">AMF</span>
          <input v-model="subForm.amf" maxlength="4" class="form-input mono" />
        </label>
        <label class="cms-field w-third">
          <span class="cms-label">APN / DNN</span>
          <input v-model="subForm.apn" required class="form-input mono" />
        </label>
        <label class="cms-field w-third">
          <span class="cms-label">Subscriber Status</span>
          <select v-model.number="subForm.subscriberStatus" class="form-input">
            <option :value="0">0 · Service Granted</option>
            <option :value="1">1 · Operator Determined Barring</option>
          </select>
        </label>
        <label class="cms-field w-third">
          <span class="cms-label">Slice SST</span>
          <select v-model.number="subForm.sliceSst" class="form-input">
            <option :value="1">1 · eMBB</option>
            <option :value="2">2 · URLLC</option>
            <option :value="3">3 · MIoT</option>
          </select>
        </label>
        <label class="cms-field w-third">
          <span class="cms-label">5QI / QCI Index</span>
          <input v-model.number="subForm.qosIndex" type="number" min="1" max="255" class="form-input" />
        </label>
        <label class="cms-field w-third">
          <span class="cms-label">ARP Priority (1–15)</span>
          <input v-model.number="subForm.arpPriority" type="number" min="1" max="15" class="form-input" />
        </label>
        <label class="cms-field w-half">
          <span class="cms-label">Downlink AMBR</span>
          <div class="tb-key-row">
            <input v-model.number="subForm.ambrDlValue" type="number" min="1" class="form-input" />
            <select v-model.number="subForm.ambrDlUnit" class="form-input">
              <option :value="1">Kbps</option>
              <option :value="2">Mbps</option>
              <option :value="3">Gbps</option>
            </select>
          </div>
        </label>
        <label class="cms-field w-half">
          <span class="cms-label">Uplink AMBR</span>
          <div class="tb-key-row">
            <input v-model.number="subForm.ambrUlValue" type="number" min="1" class="form-input" />
            <select v-model.number="subForm.ambrUlUnit" class="form-input">
              <option :value="1">Kbps</option>
              <option :value="2">Mbps</option>
              <option :value="3">Gbps</option>
            </select>
          </div>
        </label>
      </form>
      <template #footer>
        <span v-if="subError" class="cms-field-error" role="alert">{{ subError }}</span>
        <button type="button" class="btn btn-secondary" :disabled="subSaving" @click="subOpen = false">Cancel</button>
        <button type="submit" form="tb-sub-form" class="btn btn-primary" :disabled="subSaving">
          {{ subSaving ? 'Saving…' : 'Save Subscriber' }}
        </button>
      </template>
    </AppModal>

    <AppModal :open="!!keys" size="md" :title="`Keys of ${keys?.imsi ?? ''}`" description="Whoever has these can copy the SIM. The log says that you looked." @close="keys = null">
      <dl v-if="keys" class="cms-meta">
        <dt>K</dt><dd class="cms-mono">{{ keys.k }}</dd>
        <dt>OPc</dt><dd class="cms-mono">{{ keys.opc }}</dd>
      </dl>
      <template #footer><button type="button" class="btn btn-primary" @click="keys = null">Done</button></template>
    </AppModal>

    <AppModal :open="profOpen" size="md" title="New Open5GS Profile" :busy="profSaving" @close="profOpen = false">
      <form id="tb-prof-form" class="cms-form" @submit.prevent="saveProfile">
        <label class="cms-field w-half">
          <span class="cms-label">Profile Title <span class="req">*</span></span>
          <input v-model="profForm.title" required class="form-input" placeholder="e.g. Enterprise 5G URLLC" />
        </label>
        <label class="cms-field w-half">
          <span class="cms-label">APN / DNN <span class="req">*</span></span>
          <input v-model="profForm.apn" required class="form-input mono" />
        </label>
        <label class="cms-field w-third">
          <span class="cms-label">Slice SST</span>
          <select v-model.number="profForm.sliceSst" class="form-input">
            <option :value="1">1 · eMBB</option>
            <option :value="2">2 · URLLC</option>
            <option :value="3">3 · MIoT</option>
          </select>
        </label>
        <label class="cms-field w-third">
          <span class="cms-label">5QI / QCI</span>
          <input v-model.number="profForm.qosIndex" type="number" min="1" max="255" class="form-input" />
        </label>
        <label class="cms-field w-third">
          <span class="cms-label">ARP Priority</span>
          <input v-model.number="profForm.arpPriority" type="number" min="1" max="15" class="form-input" />
        </label>
        <label class="cms-field w-half">
          <span class="cms-label">Downlink AMBR</span>
          <div class="tb-key-row">
            <input v-model.number="profForm.ambrDlValue" type="number" min="1" class="form-input" />
            <select v-model.number="profForm.ambrDlUnit" class="form-input">
              <option :value="2">Mbps</option>
              <option :value="3">Gbps</option>
            </select>
          </div>
        </label>
        <label class="cms-field w-half">
          <span class="cms-label">Uplink AMBR</span>
          <div class="tb-key-row">
            <input v-model.number="profForm.ambrUlValue" type="number" min="1" class="form-input" />
            <select v-model.number="profForm.ambrUlUnit" class="form-input">
              <option :value="2">Mbps</option>
              <option :value="3">Gbps</option>
            </select>
          </div>
        </label>
      </form>
      <template #footer>
        <span v-if="profError" class="cms-field-error" role="alert">{{ profError }}</span>
        <button type="button" class="btn btn-secondary" :disabled="profSaving" @click="profOpen = false">Cancel</button>
        <button type="submit" form="tb-prof-form" class="btn btn-primary" :disabled="profSaving">
          {{ profSaving ? 'Saving…' : 'Create Profile' }}
        </button>
      </template>
    </AppModal>

    <ConfirmDialog
      :is-open="!!deletingSub"
      danger
      :title="`Delete subscriber ${deletingSub?.imsi}?`"
      message="This removes the IMSI record from the Open5GS subscriber database."
      confirm-label="Delete"
      @confirm="deleteSubConfirmed"
      @cancel="deletingSub = null"
    />

    <ConfirmDialog
      :is-open="!!deletingProf"
      danger
      :title="`Delete profile ${deletingProf?.title}?`"
      message="Existing subscribers keep their settings, but this template will be removed."
      confirm-label="Delete"
      @confirm="deleteProfConfirmed"
      @cancel="deletingProf = null"
    />
  </div>
</template>

<style scoped>
.tb-head-actions { display: flex; gap: 0.6rem; }
.tb-tabs { display: flex; gap: 0.5rem; margin-bottom: 1rem; }
.tb-tab { border: 1px solid var(--color-border, #e5e7eb); background: #fff; padding: 0.5rem 1rem; border-radius: 999px; font-weight: 600; font-size: 0.86rem; cursor: pointer; }
.tb-tab.active { background: #111827; color: #fff; border-color: #111827; }
.tb-table-wrap { overflow-x: auto; padding: 0; }
.tb-table { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
.tb-table th, .tb-table td { text-align: left; padding: 0.8rem 0.9rem; border-bottom: 1px solid var(--color-border, #e5e7eb); vertical-align: middle; }
.tb-table th { font-size: 0.74rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--color-text-muted, #64748b); }
.tb-badge { display: inline-block; padding: 0.18rem 0.6rem; border-radius: 999px; font-size: 0.74rem; font-weight: 700; text-transform: uppercase; }
.tb-badge.granted { background: #dcfce7; color: #166534; }
.tb-badge.barred { background: #fee2e2; color: #b91c1c; }
.tb-row-actions { display: flex; align-items: center; gap: 0.4rem; }
.tb-key-row { display: flex; gap: 0.4rem; }
.tb-prof-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 1rem; }
.tb-prof-card { display: grid; gap: 0.65rem; }
.tb-prof-top { display: flex; justify-content: space-between; align-items: center; }
.tb-prof-meta { display: grid; gap: 0.3rem; font-size: 0.84rem; color: var(--color-text-muted, #64748b); }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.8rem; }
</style>
