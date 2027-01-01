<script setup lang="ts">
import { Globe, Plus, Save, ShieldAlert, Trash2 } from 'lucide-vue-next';

useHead({ title: 'Geo & Country Rules' });

interface RedirectRule {
  id: string;
  match: string;
  except: string[];
  targetUrl: string;
  statusCode: 302 | 307;
}

interface GeoConfig {
  enabled: boolean;
  primaryCountry: string;
  primaryCity: string;
  allowedRegisterCountries: string[];
  blockedRegions: string[];
  blockedRegionExceptions: string[];
  blockedCountries: string[];
  redirects: RedirectRule[];
  registerPathPrefixes: string[];
  updatedAt: string;
}

const loading = ref(true);
const saving = ref(false);
const error = ref('');
const notice = ref('');
/** Telebey didn't answer, so these are the rules that Admin saved last. */
const old = ref(false);

const regions = ref<string[]>([]);
const config = ref<GeoConfig | null>(null);

const allowedRegisterText = ref('');
const blockedCountriesText = ref('');
const blockedExceptionsText = ref('');
const registerPathsText = ref('');

// Simulator
const simCountry = ref('IR');
const simPath = ref('/');
const simResult = ref<{ action: string; country: string; countryName: string; reason: string; redirectUrl?: string } | null>(null);

async function load() {
  loading.value = true;
  try {
    const res = await $fetch<{ config: GeoConfig; regions: string[]; telebey: boolean }>('/api/geo/config');
    config.value = res.config;
    old.value = !res.telebey;
    regions.value = res.regions;
    allowedRegisterText.value = res.config.allowedRegisterCountries.join(', ');
    blockedCountriesText.value = res.config.blockedCountries.join(', ');
    blockedExceptionsText.value = res.config.blockedRegionExceptions.join(', ');
    registerPathsText.value = res.config.registerPathPrefixes.join('\n');
    error.value = '';
    await runSimulation();
  } catch (e: any) {
    error.value = e?.data?.error || 'Could not load geo rules.';
  } finally {
    loading.value = false;
  }
}

function splitCodes(text: string): string[] {
  return text
    .split(/[,\s]+/)
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
}

function toggleBlockedRegion(region: string) {
  if (!config.value) return;
  const set = new Set(config.value.blockedRegions);
  if (set.has(region)) set.delete(region);
  else set.add(region);
  config.value.blockedRegions = Array.from(set);
}

function addRedirect() {
  if (!config.value) return;
  config.value.redirects.push({
    id: `redir-${Date.now().toString(36)}`,
    match: 'NL',
    except: [],
    targetUrl: 'http://localhost:3002/',
    statusCode: 302,
  });
}

function removeRedirect(idx: number) {
  if (!config.value) return;
  config.value.redirects.splice(idx, 1);
}

async function save() {
  if (!config.value) return;
  saving.value = true;
  error.value = '';
  notice.value = '';
  try {
    const payload: Partial<GeoConfig> = {
      enabled: config.value.enabled,
      primaryCountry: config.value.primaryCountry,
      primaryCity: config.value.primaryCity,
      allowedRegisterCountries: splitCodes(allowedRegisterText.value),
      blockedRegions: config.value.blockedRegions,
      blockedRegionExceptions: splitCodes(blockedExceptionsText.value),
      blockedCountries: splitCodes(blockedCountriesText.value),
      redirects: config.value.redirects,
      registerPathPrefixes: registerPathsText.value
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
    };
    const res = await $fetch<{ config: GeoConfig; telebey: boolean }>('/api/geo/config', { method: 'PUT', body: payload });
    config.value = res.config;
    old.value = !res.telebey;
    if (res.telebey) notice.value = 'Saved, and Telebey uses these rules now. Other sites follow when they read the same rules file as Admin.';
    else error.value = 'Saved here, but Telebey could not be reached and still uses the old rules. Save again when it is back.';
    await runSimulation();
  } catch (e: any) {
    error.value = e?.data?.error || 'Could not save geo rules.';
  } finally {
    saving.value = false;
  }
}

async function runSimulation() {
  if (!simCountry.value) return;
  try {
    const res = await $fetch<{ simulation: any }>('/api/geo/config', {
      query: { simulate: simCountry.value, path: simPath.value },
    });
    simResult.value = res.simulation;
  } catch {
    simResult.value = null;
  }
}

onMounted(load);
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><Globe :size="22" /> Geo &amp; Country Rules</h1>
        <p class="cms-desc">
          Powered by CountryDetector across all Arabic Diraco websites (Web, DIRACO, HomeNet, Telebey, Diraco Pay, Portal). Focuses registration on Dubai (UAE) and blocks unsupported regions.
        </p>
      </div>
      <button type="button" class="btn btn-primary" :disabled="saving || !config" @click="save">
        <Save :size="15" /> {{ saving ? 'Saving…' : 'Save Rules' }}
      </button>
    </div>

    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="old && !error" class="cms-warning" role="status">Telebey doesn’t answer right now, so these are the rules that Admin saved last.</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>
    <p v-if="loading && !config" class="cms-muted">Loading country rules…</p>

    <template v-if="config">
      <!-- Live Policy Simulator -->
      <section class="cms-card geo-sim">
        <div class="geo-sim-head">
          <strong><ShieldAlert :size="16" /> Live Country Simulator</strong>
          <span class="cms-muted">Test any country &amp; path (or append <code>?geo_test=IR</code> on any local site URL)</span>
        </div>
        <div class="geo-sim-row">
          <select v-model="simCountry" class="form-input" @change="runSimulation">
            <option value="AE">AE — United Arab Emirates (Dubai)</option>
            <option value="IR">IR — Iran</option>
            <option value="CN">CN — China</option>
            <option value="IN">IN — India (Asia)</option>
            <option value="JP">JP — Japan (Asia)</option>
            <option value="NL">NL — Netherlands (Europe)</option>
            <option value="GB">GB — United Kingdom (Europe)</option>
            <option value="US">US — United States (America)</option>
            <option value="SA">SA — Saudi Arabia (Asia/GCC)</option>
          </select>
          <input v-model="simPath" class="form-input" placeholder="/ or /register or /activate" @input="runSimulation" />
          <button type="button" class="btn btn-secondary" @click="runSimulation">Test</button>
        </div>
        <div v-if="simResult" :class="['geo-sim-res', simResult.action]">
          <strong>{{ simResult.action.toUpperCase() }}</strong>
          <span>{{ simResult.countryName }} ({{ simResult.country }}) — {{ simResult.reason }}</span>
          <code v-if="simResult.redirectUrl">→ {{ simResult.redirectUrl }}</code>
        </div>
      </section>

      <div class="geo-grid">
        <!-- Core Dubai Focus & Access Settings -->
        <section class="cms-card geo-box">
          <h2>Dubai Focus &amp; Registration Eligibility</h2>
          <label class="cms-check-row">
            <input v-model="config.enabled" type="checkbox" /> Enable Country Detect &amp; Geo Restrictions on all Diraco sites
          </label>
          <label class="cms-field">
            <span class="cms-label">Primary City</span>
            <input v-model="config.primaryCity" class="form-input" />
          </label>
          <label class="cms-field">
            <span class="cms-label">Allowed Registration Countries (ISO-2, comma-separated)</span>
            <input v-model="allowedRegisterText" class="form-input mono" placeholder="AE" />
            <span class="cms-hint">Countries outside this list (that are not fully blocked) can browse public pages, but cannot register, submit listings, or activate SIMs.</span>
          </label>
          <label class="cms-field">
            <span class="cms-label">Registration / Action Path Prefixes (one per line)</span>
            <textarea v-model="registerPathsText" rows="6" class="form-input mono" />
          </label>
        </section>

        <!-- Full Site Block (HTTP 451) -->
        <section class="cms-card geo-box">
          <h2>Full Site Block (HTTP 451 — Cannot View Site)</h2>
          <div class="cms-field">
            <span class="cms-label">Blocked Regions</span>
            <div class="geo-chips">
              <button
                v-for="r in regions"
                :key="r"
                type="button"
                :class="['geo-chip', { active: config.blockedRegions.includes(r) }]"
                @click="toggleBlockedRegion(r)"
              >
                {{ r }}
              </button>
            </div>
          </div>

          <label class="cms-field">
            <span class="cms-label">Region Exceptions (Stay Allowed Inside Blocked Region)</span>
            <input v-model="blockedExceptionsText" class="form-input mono" placeholder="AE" />
            <span class="cms-hint">Keep <code>AE</code> here so Dubai (UAE) stays active while the rest of <code>ASIA</code> is blocked.</span>
          </label>

          <label class="cms-field">
            <span class="cms-label">Explicitly Blocked Countries (ISO-2)</span>
            <input v-model="blockedCountriesText" class="form-input mono" placeholder="IR, CN, KP, SY" />
            <span class="cms-hint">Visitors from these countries (e.g. Iran <code>IR</code>, China <code>CN</code>) immediately receive an HTTP 451 Regional Availability notice.</span>
          </label>
        </section>
      </div>

      <!-- Country Redirect Rules -->
      <section class="cms-card geo-box">
        <div class="geo-redir-head">
          <div>
            <h2>Country Redirect Rules</h2>
            <p class="cms-muted">Optional automatic redirects by ISO-2 country code or region (e.g. EUROPE, AMERICA, *).</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" @click="addRedirect">
            <Plus :size="14" /> Add Redirect Rule
          </button>
        </div>

        <div v-if="config.redirects.length === 0" class="cms-muted">No redirect rules configured.</div>
        <div v-else class="geo-redir-list">
          <div v-for="(rule, idx) in config.redirects" :key="rule.id" class="geo-redir-row">
            <input v-model="rule.match" class="form-input mono" placeholder="Country or Region (e.g. NL, EUROPE)" />
            <input v-model="rule.targetUrl" class="form-input" placeholder="https://..." />
            <select v-model.number="rule.statusCode" class="form-input">
              <option :value="302">302 Temp</option>
              <option :value="307">307 Preserve</option>
            </select>
            <button type="button" class="cms-icon-btn" title="Remove rule" @click="removeRedirect(idx)">
              <Trash2 :size="16" />
            </button>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.geo-sim { display: grid; gap: 0.75rem; margin-bottom: 1.25rem; }
.geo-sim-head { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; flex-wrap: wrap; }
.geo-sim-head strong { display: inline-flex; align-items: center; gap: 0.4rem; }
.geo-sim-row { display: grid; grid-template-columns: 1.2fr 1fr auto; gap: 0.6rem; }
.geo-sim-res { padding: 0.7rem 0.9rem; border-radius: 10px; display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; font-size: 0.86rem; }
.geo-sim-res.allow { background: #dcfce7; color: #166534; }
.geo-sim-res.browse-only { background: #eff6ff; color: #1d4ed8; }
.geo-sim-res.block-register { background: #fef3c7; color: #92400e; }
.geo-sim-res.block-site { background: #fee2e2; color: #b91c1c; }
.geo-sim-res.redirect { background: #f3e8ff; color: #6b21a8; }
.geo-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; margin-bottom: 1.25rem; }
.geo-box { display: grid; gap: 0.9rem; align-content: start; }
.geo-box h2 { margin: 0; font-size: 1.05rem; }
.geo-chips { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-top: 0.25rem; }
.geo-chip { border: 1px solid var(--color-border, #e5e7eb); background: #fff; padding: 0.3rem 0.7rem; border-radius: 999px; font-size: 0.76rem; font-weight: 700; cursor: pointer; }
.geo-chip.active { background: #dc2626; color: #fff; border-color: #dc2626; }
.geo-redir-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; }
.geo-redir-list { display: grid; gap: 0.6rem; }
.geo-redir-row { display: grid; grid-template-columns: 180px minmax(0, 1fr) 130px auto; gap: 0.5rem; align-items: center; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.84rem; }
@media (max-width: 900px) {
  .geo-grid, .geo-sim-row, .geo-redir-row { grid-template-columns: 1fr; }
}
</style>
