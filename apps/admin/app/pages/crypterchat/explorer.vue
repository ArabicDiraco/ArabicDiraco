<script setup lang="ts">
import { ExternalLink, RefreshCw, ShieldAlert, ShieldCheck, Zap } from 'lucide-vue-next';

useHead({ title: 'CrypterChat ChatScan Explorer' });

interface ChatRecord {
  ref: string;
  hash: string;
  id: number;
  commitment: string;
  ciphertextHash: string;
  size: number;
  protocol: string;
  protocolLabel?: string;
  status: string;
  receivedAt: string;
  blockHeight?: number | null;
}

interface ChatBlock {
  height: number;
  hash: string;
  timestamp: string;
  chainlocked: boolean;
  recordCount: number;
  totalBytes: number;
}

interface ExplorerRes {
  status: {
    network: string;
    status: string;
    height?: number;
    last24h?: { records: number; bytes: number };
    perRecord?: { confirmed: number; rejected: number; anchored: number };
  };
  records: ChatRecord[];
  blocks: ChatBlock[];
  stats: {
    contentRejections: number;
    totalIngested: number;
    localRecordCount: number;
    localBlockCount: number;
  };
}

const { site, problem } = useCrypterChat();
const data = ref<ExplorerRes | null>(null);
const tab = ref<'records' | 'blocks'>('records');
const protocol = ref('C7');
const payloadSize = ref(2048);
const loading = ref(true);
const busy = ref(false);
const error = ref('');
const notice = ref('');

async function load() {
  loading.value = true;
  try {
    data.value = await $fetch<ExplorerRes>('/api/crypterchat/explorer');
    error.value = '';
  } catch (e) {
    error.value = problem(e);
  } finally {
    loading.value = false;
  }
}

async function submitHealthDigest() {
  busy.value = true;
  error.value = '';
  notice.value = '';
  try {
    const res = await $fetch<{ record: ChatRecord }>('/api/crypterchat/explorer', {
      method: 'POST',
      body: { action: 'ingest', protocol: protocol.value, size: payloadSize.value },
    });
    notice.value = `Indexed commitment #${res.record.id} (${res.record.protocol}) and broadcast via live SSE.`;
    await load();
  } catch (e) {
    error.value = problem(e);
  } finally {
    busy.value = false;
  }
}

async function testPlaintextGuard() {
  busy.value = true;
  error.value = '';
  notice.value = '';
  try {
    const res = await $fetch<{ guarded: boolean; rejection: { error: string; totalRejections: number } }>(
      '/api/crypterchat/explorer',
      { method: 'POST', body: { action: 'testRejection' } },
    );
    notice.value = `Zero-plaintext guard verified: rejected with "${res.rejection.error}" (total blocked: ${res.rejection.totalRejections}).`;
    await load();
  } catch (e) {
    error.value = problem(e);
  } finally {
    busy.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><Zap :size="22" /> ChatScan CDCI X11 Explorer</h1>
        <p class="cms-desc">
          Inspect zero-plaintext commitments, CDCI X11 blocks, and verify the HTTP 400 content_rejected boundary guard.
        </p>
      </div>
      <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
        <a :href="`${site}/explorer`" target="_blank" rel="noopener noreferrer" class="btn btn-secondary">
          <ExternalLink :size="15" /> Public Explorer
        </a>
        <button type="button" class="btn btn-secondary" :disabled="loading" @click="load">
          <RefreshCw :size="15" /> Refresh
        </button>
      </div>
    </div>

    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>
    <p v-if="loading && !data" class="cms-muted">Loading ChatScan telemetry…</p>

    <template v-if="data">
      <div class="cc-kpis">
        <div class="cms-card">
          <div class="cc-kpi-lbl">CDCI Chain</div>
          <div class="cc-kpi-val" style="color: #10b981; text-transform: capitalize;">{{ data.status.status }}</div>
          <div class="cms-muted">{{ data.status.network }} · Height #{{ data.status.height ?? 0 }}</div>
        </div>
        <div class="cms-card">
          <div class="cc-kpi-lbl">24h Commitments</div>
          <div class="cc-kpi-val">{{ data.status.last24h?.records ?? data.records.length }}</div>
          <div class="cms-muted">{{ data.status.perRecord?.anchored ?? 0 }} anchored on CDCI</div>
        </div>
        <div class="cms-card">
          <div class="cc-kpi-lbl">Plaintext Guard Blocks</div>
          <div class="cc-kpi-val" style="color: #ef4444;">{{ data.stats.contentRejections }}</div>
          <div class="cms-muted">HTTP 400 content_rejected</div>
        </div>
        <div class="cms-card">
          <div class="cc-kpi-lbl">Indexed Blocks</div>
          <div class="cc-kpi-val">{{ data.blocks.length }}</div>
          <div class="cms-muted">X11 PoW + ChainLock</div>
        </div>
      </div>

      <div class="cms-card" style="margin-bottom: 1rem; display: flex; gap: 0.75rem; align-items: flex-end; flex-wrap: wrap;">
        <div>
          <label class="form-label">Protocol</label>
          <select v-model="protocol" class="form-input">
            <option value="C7">C7 (Direct E2EE)</option>
            <option value="C7G">C7G (Group Ratchet)</option>
            <option value="ETH">ETH (EVM Envelope)</option>
            <option value="X11">X11 (CDCI Anchor)</option>
          </select>
        </div>
        <div>
          <label class="form-label">Ciphertext Bytes</label>
          <input v-model.number="payloadSize" type="number" min="64" class="form-input" style="width: 140px;" />
        </div>
        <button type="button" class="btn btn-primary" :disabled="busy" @click="submitHealthDigest">
          <ShieldCheck :size="15" /> Submit Test Commitment
        </button>
        <button type="button" class="btn btn-secondary" :disabled="busy" @click="testPlaintextGuard">
          <ShieldAlert :size="15" /> Test Plaintext Rejection
        </button>
      </div>

      <div class="cc-tabs">
        <button type="button" :class="['cc-tab', { active: tab === 'records' }]" @click="tab = 'records'">
          Message Commitments ({{ data.records.length }})
        </button>
        <button type="button" :class="['cc-tab', { active: tab === 'blocks' }]" @click="tab = 'blocks'">
          CDCI X11 Blocks ({{ data.blocks.length }})
        </button>
      </div>

      <div v-if="tab === 'records'" class="cms-card cc-table-wrap">
        <table class="cc-table">
          <thead>
            <tr>
              <th>Ref / Commitment</th>
              <th>Protocol</th>
              <th>Size</th>
              <th>Block</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="rec in data.records" :key="rec.ref">
              <td>
                <a :href="`${site}/tx/${rec.ref}`" target="_blank" rel="noopener noreferrer" class="mono" style="color: #2563eb; font-weight: 600;">
                  {{ rec.hash.slice(0, 16) }}…/{{ rec.id }} ↗
                </a>
                <div class="cms-muted mono">{{ rec.commitment.slice(0, 28) }}…</div>
              </td>
              <td>{{ rec.protocolLabel || rec.protocol }}</td>
              <td class="mono">{{ rec.size.toLocaleString() }} B</td>
              <td class="mono">
                <a v-if="rec.blockHeight != null" :href="`${site}/block/${rec.blockHeight}`" target="_blank" rel="noopener noreferrer" style="color: #2563eb;">
                  #{{ rec.blockHeight }}
                </a>
                <span v-else class="cms-muted">pending</span>
              </td>
              <td><span class="cc-pill active">{{ rec.status }}</span></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-else class="cms-card cc-table-wrap">
        <table class="cc-table">
          <thead>
            <tr>
              <th>Height</th>
              <th>Block Hash</th>
              <th>Records</th>
              <th>Ciphertext Bytes</th>
              <th>Timestamp</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="blk in data.blocks" :key="blk.height">
              <td>
                <a :href="`${site}/block/${blk.height}`" target="_blank" rel="noopener noreferrer" class="mono" style="color: #2563eb; font-weight: 700;">
                  #{{ blk.height }} ↗
                </a>
              </td>
              <td class="mono">{{ blk.hash.slice(0, 26) }}…</td>
              <td class="mono">{{ blk.recordCount }}</td>
              <td class="mono">{{ blk.totalBytes.toLocaleString() }} B</td>
              <td class="cms-muted mono">{{ new Date(blk.timestamp).toLocaleString() }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </div>
</template>

<style scoped>
.cc-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 0.9rem; margin-bottom: 1rem; }
.cc-kpi-lbl { font-size: 0.76rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--color-text-muted, #64748b); }
.cc-kpi-val { font-size: 1.65rem; font-weight: 800; margin: 0.25rem 0; }
.cc-tabs { display: flex; gap: 0.5rem; margin-bottom: 1rem; }
.cc-tab { border: 1px solid var(--color-border, #e5e7eb); background: #fff; padding: 0.5rem 1rem; border-radius: 999px; font-weight: 600; font-size: 0.86rem; cursor: pointer; }
.cc-tab.active { background: #111827; color: #fff; border-color: #111827; }
.cc-table-wrap { overflow-x: auto; padding: 0; }
.cc-table { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
.cc-table th, .cc-table td { text-align: left; padding: 0.8rem 0.9rem; border-bottom: 1px solid var(--color-border, #e5e7eb); vertical-align: top; }
.cc-table th { font-size: 0.74rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--color-text-muted, #64748b); }
.cc-pill { display: inline-block; padding: 0.2rem 0.65rem; border-radius: 999px; font-size: 0.72rem; font-weight: 700; text-transform: uppercase; }
.cc-pill.active { background: #dcfce7; color: #15803d; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.8rem; }
.form-label { display: block; font-size: 0.76rem; font-weight: 600; margin-bottom: 0.25rem; color: var(--color-text-muted, #64748b); }
</style>
