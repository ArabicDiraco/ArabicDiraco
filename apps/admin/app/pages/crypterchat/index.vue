<script setup lang="ts">
import { ExternalLink, RefreshCw, Save, Shield } from 'lucide-vue-next';

useHead({ title: 'CrypterChat Overview' });

interface OverviewRes {
  counts: {
    apiKeys: number;
    activeKeys: number;
    servers: number;
    onlineServers: number;
    communityPosts: number;
    communityComments: number;
    blogPosts: number;
    caseStudies: number;
    docs: number;
    apiLogs: number;
  };
  globals: {
    announcementBar: { enabled: boolean; text: string; linkText: string; linkUrl: string };
    hero: { eyebrow: string; title: string; description: string; appStoreUrl: string; googlePlayUrl: string };
    stats: Array<{ number: string; label: string }>;
    cta: { title: string; body: string; primaryBtnText: string; primaryBtnUrl: string; secondaryBtnText: string; secondaryBtnUrl: string };
    githubUrl: string;
    npmUrl: string;
  };
  explorer: {
    network: string;
    status: string;
    height?: number;
    last24h?: { records: number; bytes: number };
    perRecord?: { confirmed: number; rejected: number };
  };
}

const { site, problem } = useCrypterChat();
const data = ref<OverviewRes | null>(null);
const loading = ref(true);
const saving = ref(false);
const error = ref('');
const notice = ref('');

async function load() {
  loading.value = true;
  try {
    data.value = await $fetch<OverviewRes>('/api/crypterchat/overview');
    error.value = '';
  } catch (e) {
    error.value = problem(e);
  } finally {
    loading.value = false;
  }
}

async function saveGlobals() {
  if (!data.value) return;
  saving.value = true;
  error.value = '';
  notice.value = '';
  try {
    const res = await $fetch<{ globals: OverviewRes['globals'] }>('/api/crypterchat/globals', {
      method: 'PATCH',
      body: data.value.globals,
    });
    data.value.globals = res.globals;
    notice.value = 'Homepage & Announcement Bar saved live.';
  } catch (e) {
    error.value = problem(e);
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><Shield :size="22" /> CrypterChat Overview &amp; Homepage</h1>
        <p class="cms-desc">
          Monitor live CDCI X11 Explorer metrics, manage global announcement bar, hero copy, stats, and CTA banner.
        </p>
      </div>
      <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
        <a :href="site" target="_blank" rel="noopener noreferrer" class="btn btn-secondary">
          <ExternalLink :size="15" /> Open CrypterChat
        </a>
        <button type="button" class="btn btn-secondary" :disabled="loading" @click="load">
          <RefreshCw :size="15" /> Refresh
        </button>
      </div>
    </div>

    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>
    <p v-if="loading && !data" class="cms-muted">Loading CrypterChat telemetry…</p>

    <template v-if="data">
      <!-- KPI Grid -->
      <div class="cc-kpis">
        <div class="cms-card">
          <div class="cc-kpi-lbl">CDCI X11 Network</div>
          <div class="cc-kpi-val" style="color: #10b981; text-transform: capitalize;">{{ data.explorer.status }}</div>
          <div class="cms-muted">{{ data.explorer.network }} · {{ data.explorer.last24h?.records ?? 0 }} records (24h)</div>
        </div>
        <div class="cms-card">
          <div class="cc-kpi-lbl">Server API Keys</div>
          <div class="cc-kpi-val">{{ data.counts.activeKeys }} / {{ data.counts.apiKeys }}</div>
          <div class="cms-muted">Active keys · {{ data.counts.apiLogs }} recent logs</div>
        </div>
        <div class="cms-card">
          <div class="cc-kpi-lbl">Private Nodes</div>
          <div class="cc-kpi-val">{{ data.counts.onlineServers }} / {{ data.counts.servers }}</div>
          <div class="cms-muted">Online self-hosted relays</div>
        </div>
        <div class="cms-card">
          <div class="cc-kpi-lbl">Content &amp; Community</div>
          <div class="cc-kpi-val">{{ data.counts.communityPosts }} / {{ data.counts.blogPosts }}</div>
          <div class="cms-muted">Discussions · Blog · {{ data.counts.caseStudies }} case studies · {{ data.counts.docs }} docs</div>
        </div>
      </div>

      <!-- Announcement Bar -->
      <div class="cms-card cc-form-card">
        <h2 class="cc-sec-h2">Top Announcement Bar</h2>
        <label class="cc-check">
          <input v-model="data.globals.announcementBar.enabled" type="checkbox" />
          <span>Show top announcement bar across CrypterChat</span>
        </label>
        <div class="cc-grid-2">
          <div>
            <label class="form-label">Announcement Text</label>
            <input v-model="data.globals.announcementBar.text" class="form-input" />
          </div>
          <div class="cc-grid-2">
            <div>
              <label class="form-label">Link Label</label>
              <input v-model="data.globals.announcementBar.linkText" class="form-input" />
            </div>
            <div>
              <label class="form-label">Link URL</label>
              <input v-model="data.globals.announcementBar.linkUrl" class="form-input" />
            </div>
          </div>
        </div>
      </div>

      <!-- Hero & Stats -->
      <div class="cms-card cc-form-card">
        <h2 class="cc-sec-h2">Homepage Hero &amp; Stats</h2>
        <div class="cc-grid-2">
          <div>
            <label class="form-label">Hero Eyebrow</label>
            <input v-model="data.globals.hero.eyebrow" class="form-input" />
            <label class="form-label" style="margin-top: 0.75rem;">Hero Title (one line per break)</label>
            <textarea v-model="data.globals.hero.title" class="form-input" rows="4" />
          </div>
          <div>
            <label class="form-label">Hero Description</label>
            <textarea v-model="data.globals.hero.description" class="form-input" rows="3" />
            <div class="cc-grid-2" style="margin-top: 0.75rem;">
              <div>
                <label class="form-label">App Store URL</label>
                <input v-model="data.globals.hero.appStoreUrl" class="form-input" />
              </div>
              <div>
                <label class="form-label">Google Play URL</label>
                <input v-model="data.globals.hero.googlePlayUrl" class="form-input" />
              </div>
            </div>
          </div>
        </div>

        <div class="cc-grid-4" style="margin-top: 1rem;">
          <div v-for="(stat, i) in data.globals.stats" :key="i">
            <label class="form-label">Stat {{ i + 1 }} Value</label>
            <input v-model="stat.number" class="form-input" style="margin-bottom: 0.35rem;" />
            <input v-model="stat.label" class="form-input" placeholder="Label" />
          </div>
        </div>
      </div>

      <!-- CTA Banner -->
      <div class="cms-card cc-form-card">
        <h2 class="cc-sec-h2">Bottom CTA Banner</h2>
        <div class="cc-grid-2">
          <div>
            <label class="form-label">CTA Title</label>
            <input v-model="data.globals.cta.title" class="form-input" />
          </div>
          <div>
            <label class="form-label">GitHub Repository URL</label>
            <input v-model="data.globals.githubUrl" class="form-input" />
          </div>
        </div>
        <label class="form-label" style="margin-top: 0.75rem;">CTA Body</label>
        <textarea v-model="data.globals.cta.body" class="form-input" rows="2" />
        <div class="cc-grid-4" style="margin-top: 0.75rem;">
          <div>
            <label class="form-label">Primary Button</label>
            <input v-model="data.globals.cta.primaryBtnText" class="form-input" />
          </div>
          <div>
            <label class="form-label">Primary URL</label>
            <input v-model="data.globals.cta.primaryBtnUrl" class="form-input" />
          </div>
          <div>
            <label class="form-label">Secondary Button</label>
            <input v-model="data.globals.cta.secondaryBtnText" class="form-input" />
          </div>
          <div>
            <label class="form-label">Secondary URL</label>
            <input v-model="data.globals.cta.secondaryBtnUrl" class="form-input" />
          </div>
        </div>

        <div style="margin-top: 1.15rem;">
          <button type="button" class="btn btn-primary" :disabled="saving" @click="saveGlobals">
            <Save :size="15" /> {{ saving ? 'Saving…' : 'Save Homepage & Globals' }}
          </button>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.cc-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 0.9rem; margin-bottom: 1.15rem; }
.cc-kpi-lbl { font-size: 0.76rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--color-text-muted, #64748b); }
.cc-kpi-val { font-size: 1.65rem; font-weight: 800; margin: 0.25rem 0; }
.cc-form-card { margin-bottom: 1rem; display: grid; gap: 0.75rem; }
.cc-sec-h2 { font-size: 1rem; font-weight: 700; margin: 0 0 0.25rem; }
.cc-check { display: inline-flex; align-items: center; gap: 0.5rem; font-size: 0.9rem; font-weight: 600; cursor: pointer; }
.cc-grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 0.85rem; }
.cc-grid-4 { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 0.75rem; }
.form-label { display: block; font-size: 0.78rem; font-weight: 600; margin-bottom: 0.3rem; color: var(--color-text-muted, #64748b); }
</style>
