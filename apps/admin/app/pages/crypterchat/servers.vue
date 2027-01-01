<script setup lang="ts">
import { Activity, Plus, RefreshCw, Server, Trash2 } from 'lucide-vue-next';

useHead({ title: 'CrypterChat Servers & Nodes' });

interface ServerConfig {
  id: string;
  ownerId: string;
  ownerName: string;
  name: string;
  restApiUrl: string;
  wsUrl: string;
  identityKey: string;
  requireMtls: boolean;
  ephemeralStorage: boolean;
  status: 'online' | 'offline' | 'unverified';
  updatedAt: string;
}

const { problem } = useCrypterChat();
const servers = ref<ServerConfig[]>([]);
const loading = ref(true);
const error = ref('');
const notice = ref('');

const showNew = ref(false);
const form = ref({
  name: '',
  restApiUrl: 'https://api.crypterchat.ae',
  wsUrl: 'wss://ws.crypterchat.ae',
  requireMtls: true,
  ephemeralStorage: true,
});

async function load() {
  loading.value = true;
  try {
    const res = await $fetch<{ servers: ServerConfig[] }>('/api/crypterchat/servers?all=1');
    servers.value = res.servers;
    error.value = '';
  } catch (e) {
    error.value = problem(e);
  } finally {
    loading.value = false;
  }
}

async function addServer() {
  try {
    await $fetch('/api/crypterchat/servers', {
      method: 'PUT',
      body: { ...form.value, ownerId: `node-${Date.now()}` },
    });
    showNew.value = false;
    form.value.name = '';
    notice.value = 'Self-hosted server node registered.';
    await load();
  } catch (e) {
    error.value = problem(e);
  }
}

async function testNode(s: ServerConfig) {
  try {
    const res = await $fetch<{ message: string }>('/api/crypterchat/servers', {
      method: 'POST',
      body: s,
    });
    notice.value = `${s.name}: ${res.message}`;
    await load();
  } catch (e) {
    error.value = problem(e);
  }
}

async function removeNode(s: ServerConfig) {
  try {
    await $fetch(`/api/crypterchat/servers?id=${encodeURIComponent(s.id)}`, { method: 'DELETE' });
    notice.value = `Removed node ${s.name}.`;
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
        <h1 class="cms-title"><Server :size="22" /> CrypterChat Self-Hosted Servers</h1>
        <p class="cms-desc">Inspect, test, and manage registered private CrypterChat REST &amp; WebSocket relay nodes.</p>
      </div>
      <div style="display: flex; gap: 0.5rem;">
        <button type="button" class="btn btn-primary" @click="showNew = !showNew">
          <Plus :size="15" /> Add Node
        </button>
        <button type="button" class="btn btn-secondary" :disabled="loading" @click="load">
          <RefreshCw :size="15" /> Refresh
        </button>
      </div>
    </div>

    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>

    <div v-if="showNew" class="cms-card" style="margin-bottom: 1rem; display: grid; gap: 0.75rem;">
      <h3 style="margin: 0;">Register Private Server Node</h3>
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 0.75rem;">
        <input v-model="form.name" class="form-input" placeholder="Node Name (e.g., Europe Relay EU-01)" />
        <input v-model="form.restApiUrl" class="form-input" placeholder="https://api.yourdomain.com" />
        <input v-model="form.wsUrl" class="form-input" placeholder="wss://ws.yourdomain.com" />
      </div>
      <div style="display: flex; gap: 1.5rem; flex-wrap: wrap;">
        <label><input v-model="form.requireMtls" type="checkbox" /> Require Mutual TLS</label>
        <label><input v-model="form.ephemeralStorage" type="checkbox" /> Ephemeral Zero-Knowledge Storage</label>
      </div>
      <div>
        <button type="button" class="btn btn-primary" @click="addServer">Save Server Node</button>
      </div>
    </div>

    <div style="display: grid; gap: 0.9rem;">
      <article v-for="s in servers" :key="s.id" class="cms-card" style="display: grid; gap: 0.65rem;">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap;">
          <div>
            <strong>{{ s.name }}</strong>
            <span :class="['cc-pill', s.status]" style="margin-left: 0.5rem;">{{ s.status }}</span>
            <div class="cms-muted" style="font-size: 0.82rem;">Owner: {{ s.ownerName }}</div>
          </div>
          <div style="display: flex; gap: 0.5rem;">
            <button type="button" class="btn btn-secondary" @click="testNode(s)">
              <Activity :size="14" /> Test
            </button>
            <button type="button" class="cms-icon-btn" title="Delete node" @click="removeNode(s)">
              <Trash2 :size="16" />
            </button>
          </div>
        </div>
        <div class="mono">REST: {{ s.restApiUrl }} &nbsp;|&nbsp; WSS: {{ s.wsUrl }}</div>
        <div class="mono cms-muted">Identity: {{ s.identityKey }}</div>
        <div class="cms-muted" style="font-size: 0.82rem;">
          mTLS: <strong>{{ s.requireMtls ? 'Enabled' : 'Disabled' }}</strong> ·
          Ephemeral Wipe: <strong>{{ s.ephemeralStorage ? 'Enabled' : 'Disabled' }}</strong>
        </div>
      </article>
    </div>
  </div>
</template>

<style scoped>
.cc-pill { display: inline-block; padding: 0.18rem 0.6rem; border-radius: 999px; font-size: 0.72rem; font-weight: 700; text-transform: uppercase; }
.cc-pill.online { background: #dcfce7; color: #15803d; }
.cc-pill.unverified { background: #fef3c7; color: #b45309; }
.cc-pill.offline { background: #fee2e2; color: #b91c1c; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.8rem; word-break: break-all; }
</style>
