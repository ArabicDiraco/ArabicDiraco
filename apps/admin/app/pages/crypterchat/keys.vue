<script setup lang="ts">
import { KeyRound, Plus, RefreshCw, Trash2 } from 'lucide-vue-next';

useHead({ title: 'CrypterChat API Keys & Logs' });

interface ApiKeyRecord {
  id: string;
  ownerName: string;
  ownerEmail: string;
  label: string;
  key: string;
  secretKey: string;
  status: 'active' | 'inactive';
  allowedIps: string[];
  accessScopes: string[];
  createdAt: string;
  lastUsedAt: string | null;
}

interface ApiLogEntry {
  id: string;
  keyId: string;
  endpoint: string;
  method: string;
  statusCode: number;
  responseTimeMs: number;
  ip: string;
  createdAt: string;
}

const { problem } = useCrypterChat();
const tab = ref<'keys' | 'logs'>('keys');
const keys = ref<ApiKeyRecord[]>([]);
const logs = ref<ApiLogEntry[]>([]);
const loading = ref(true);
const error = ref('');
const notice = ref('');

const showNew = ref(false);
const newLabel = ref('');
const newOwner = ref('CrypterChat Relay Node');
const newEmail = ref('ops@arabicdiraco.com');
const newIps = ref('');

async function load() {
  loading.value = true;
  try {
    const [kRes, lRes] = await Promise.all([
      $fetch<{ keys: ApiKeyRecord[] }>('/api/crypterchat/keys?all=1'),
      $fetch<{ logs: ApiLogEntry[] }>('/api/crypterchat/logs?all=1&limit=100'),
    ]);
    keys.value = kRes.keys;
    logs.value = lRes.logs;
    error.value = '';
  } catch (e) {
    error.value = problem(e);
  } finally {
    loading.value = false;
  }
}

async function createKey() {
  try {
    await $fetch('/api/crypterchat/keys', {
      method: 'POST',
      body: {
        standalone: true,
        label: newLabel.value || 'CrypterChat Server Key',
        ownerName: newOwner.value,
        ownerEmail: newEmail.value,
        allowedIps: newIps.value.split(',').map((s) => s.trim()).filter(Boolean),
        accessScopes: ['read_users', 'write_users', 'relay_messages'],
      },
    });
    showNew.value = false;
    newLabel.value = '';
    newIps.value = '';
    notice.value = 'Provisioned new CrypterChat API key pair.';
    await load();
  } catch (e) {
    error.value = problem(e);
  }
}

async function toggleKey(k: ApiKeyRecord) {
  const status = k.status === 'active' ? 'inactive' : 'active';
  try {
    await $fetch(`/api/crypterchat/keys/${k.id}`, { method: 'PATCH', body: { status } });
    notice.value = `Key ${k.label} marked ${status}.`;
    await load();
  } catch (e) {
    error.value = problem(e);
  }
}

async function revokeKey(k: ApiKeyRecord) {
  try {
    await $fetch(`/api/crypterchat/keys/${k.id}`, { method: 'DELETE' });
    notice.value = `Revoked API key ${k.label}.`;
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
        <h1 class="cms-title"><KeyRound :size="22" /> CrypterChat API Keys &amp; Logs</h1>
        <p class="cms-desc">Manage Server Hub API keys, IP allowlists, scopes, and inspect live /api/protected request logs.</p>
      </div>
      <div style="display: flex; gap: 0.5rem;">
        <button type="button" class="btn btn-primary" @click="showNew = !showNew">
          <Plus :size="15" /> New API Key
        </button>
        <button type="button" class="btn btn-secondary" :disabled="loading" @click="load">
          <RefreshCw :size="15" /> Refresh
        </button>
      </div>
    </div>

    <div class="cc-tabs">
      <button type="button" :class="['cc-tab', { active: tab === 'keys' }]" @click="tab = 'keys'">
        API Keys ({{ keys.length }})
      </button>
      <button type="button" :class="['cc-tab', { active: tab === 'logs' }]" @click="tab = 'logs'">
        Request Audit Logs ({{ logs.length }})
      </button>
    </div>

    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>

    <div v-if="showNew" class="cms-card" style="margin-bottom: 1rem; display: grid; gap: 0.75rem;">
      <h3 style="margin: 0;">Provision Server API Key</h3>
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 0.75rem;">
        <input v-model="newLabel" class="form-input" placeholder="Key label (e.g., Dubai Node)" />
        <input v-model="newOwner" class="form-input" placeholder="Owner name" />
        <input v-model="newEmail" class="form-input" placeholder="Owner email" />
        <input v-model="newIps" class="form-input" placeholder="Allowed IPs (optional, comma-separated)" />
      </div>
      <div>
        <button type="button" class="btn btn-primary" @click="createKey">Create Key Pair</button>
      </div>
    </div>

    <div v-if="tab === 'keys'" class="cms-card cc-table-wrap">
      <table class="cc-table">
        <thead>
          <tr>
            <th>Label &amp; Owner</th>
            <th>Public Key</th>
            <th>Scopes &amp; IPs</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="k in keys" :key="k.id">
            <td>
              <strong>{{ k.label }}</strong>
              <div class="cms-muted">{{ k.ownerName }} · {{ k.ownerEmail }}</div>
            </td>
            <td class="mono">{{ k.key }}</td>
            <td>
              <div>{{ k.accessScopes.join(', ') || 'none' }}</div>
              <div class="cms-muted">{{ k.allowedIps.length ? k.allowedIps.join(', ') : 'All IPs' }}</div>
            </td>
            <td>
              <button type="button" :class="['cc-pill', k.status]" @click="toggleKey(k)">
                {{ k.status }}
              </button>
            </td>
            <td>
              <button type="button" class="cms-icon-btn" title="Revoke key" @click="revokeKey(k)">
                <Trash2 :size="16" />
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-else class="cms-card cc-table-wrap">
      <table class="cc-table">
        <thead>
          <tr>
            <th>Timestamp</th>
            <th>Endpoint</th>
            <th>Status</th>
            <th>Latency</th>
            <th>Key ID / IP</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="l in logs" :key="l.id">
            <td class="mono cms-muted">{{ new Date(l.createdAt).toLocaleString() }}</td>
            <td class="mono">{{ l.method }} {{ l.endpoint }}</td>
            <td><span :class="['cc-pill', l.statusCode < 300 ? 'active' : 'inactive']">{{ l.statusCode }}</span></td>
            <td class="mono">{{ l.responseTimeMs }}ms</td>
            <td class="mono cms-muted">{{ l.keyId }} · {{ l.ip }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<style scoped>
.cc-tabs { display: flex; gap: 0.5rem; margin-bottom: 1rem; }
.cc-tab { border: 1px solid var(--color-border, #e5e7eb); background: #fff; padding: 0.5rem 1rem; border-radius: 999px; font-weight: 600; font-size: 0.86rem; cursor: pointer; }
.cc-tab.active { background: #111827; color: #fff; border-color: #111827; }
.cc-table-wrap { overflow-x: auto; padding: 0; }
.cc-table { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
.cc-table th, .cc-table td { text-align: left; padding: 0.8rem 0.9rem; border-bottom: 1px solid var(--color-border, #e5e7eb); vertical-align: top; }
.cc-table th { font-size: 0.74rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--color-text-muted, #64748b); }
.cc-pill { border: none; cursor: pointer; padding: 0.2rem 0.65rem; border-radius: 999px; font-size: 0.72rem; font-weight: 700; text-transform: uppercase; }
.cc-pill.active { background: #dcfce7; color: #15803d; }
.cc-pill.inactive { background: #fee2e2; color: #b91c1c; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.8rem; }
</style>
