<script setup lang="ts">
useHead({ title: 'Diraco Pay texts' });

/**
 * The Diraco Pay website's texts and languages. The website registers its fields and English/Arabic defaults with the
 * API; here an editor changes them per language. A text equal to the default, or empty, falls back to the default.
 */
const { call } = useDiracoPayApi();
const data = ref<SiteTextAdmin | null>(null);
const lang = ref('en');
const section = ref('');
const draft = reactive<Record<string, string>>({});
const error = ref('');
const notice = ref('');
const busy = ref(false);
const add = reactive({ code: '', name: '', nativeName: '', dir: 'ltr' });
const base = `/api/v1/admin/site-texts/${DIRACO_PAY_SITE}`;

const cat = computed(() => data.value?.catalogue ?? null);
const snap = computed(() => data.value?.snapshot ?? null);
const fields = computed(() => (cat.value?.fields ?? []).filter((f) => f.section === section.value));
const def = (key: string) => cat.value?.defaults?.[lang.value]?.[key] ?? cat.value?.defaults?.en?.[key] ?? '';
const dir = computed(() => snap.value?.languages.find((l) => l.code === lang.value)?.dir ?? 'ltr');
const changed = computed(() => fields.value.filter((f) => (draft[f.key] ?? '') !== current(f.key)).length);

function current(key: string) {
  return snap.value?.overrides?.[lang.value]?.[key] ?? def(key);
}

function fill() {
  for (const k of Object.keys(draft)) delete draft[k];
  for (const f of cat.value?.fields ?? []) draft[f.key] = current(f.key);
}

async function load() {
  try {
    data.value = await call<SiteTextAdmin>(base);
    if (!section.value) section.value = cat.value?.sections?.[0]?.id ?? '';
    fill();
  } catch (err) {
    error.value = payError(err);
  }
}

async function run(fn: () => Promise<SiteTextSnapshot>, done: string) {
  busy.value = true; error.value = ''; notice.value = '';
  try {
    const s = await fn();
    if (data.value) data.value.snapshot = s;
    fill();
    notice.value = done;
  } catch (err) {
    error.value = payError(err);
  } finally {
    busy.value = false;
  }
}

const save = () => run(() => call<SiteTextSnapshot>(`${base}/translations`, {
  method: 'PUT', body: { lang: lang.value, entries: Object.fromEntries(fields.value.map((f) => [f.key, draft[f.key] ?? ''])) },
}), 'Saved. The website shows it within a minute.');
const reset = () => confirm('Put this section back to the default texts for this language?')
  && run(() => call<SiteTextSnapshot>(`${base}/languages`, { method: 'POST', body: { action: 'reset', lang: lang.value, section: section.value } }), 'Section reset.');
const toggle = (l: SiteTextLanguage) => run(() => call<SiteTextSnapshot>(`${base}/languages`, { method: 'POST', body: { action: 'toggle', code: l.code, enabled: !l.enabled } }), `${l.name} ${l.enabled ? 'hidden' : 'shown'} on the website.`);
const makeDefault = (l: SiteTextLanguage) => run(() => call<SiteTextSnapshot>(`${base}/languages`, { method: 'POST', body: { action: 'default', code: l.code } }), `${l.name} is now the default language.`);
const addLanguage = () => run(() => call<SiteTextSnapshot>(`${base}/languages`, { method: 'POST', body: { action: 'add', ...add } }), 'Language added. Its texts start as the English ones.')
  .then(() => { add.code = ''; add.name = ''; add.nativeName = ''; add.dir = 'ltr'; });

watch(lang, fill);
onMounted(load);
</script>

<template>
  <div class="cms-page">
    <div class="cms-head"><div><h1 class="cms-title">Website texts</h1><p class="cms-desc">Texts and languages of the Diraco Pay website (diraco.com, diraco.ae).</p></div></div>
    <PayTabs />
    <p v-if="error" class="cms-error">{{ error }}</p>
    <p v-if="notice" class="cms-success">{{ notice }}</p>
    <p v-if="data && !cat" class="cms-warning">The website hasn't registered its texts yet. It does so when it starts with DIRACO_PAY_API_KEY set.</p>

    <template v-if="snap">
      <section class="cms-card">
        <h2 class="cms-card-title">Languages</h2>
        <div class="cms-table-wrap"><table class="cms-table">
          <thead><tr><th>Language</th><th>Code</th><th>Direction</th><th>On the website</th><th></th></tr></thead>
          <tbody><tr v-for="l in snap.languages" :key="l.code">
            <td>{{ l.name }} <span class="cms-muted">{{ l.nativeName }}</span> <span v-if="l.code === snap.defaultLanguage" class="cms-badge published">Default</span></td>
            <td class="cms-mono">{{ l.code }}</td><td>{{ l.dir === 'rtl' ? 'Right to left' : 'Left to right' }}</td>
            <td><button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="toggle(l)">{{ l.enabled ? 'Shown · hide' : 'Hidden · show' }}</button></td>
            <td><button v-if="l.code !== snap.defaultLanguage && l.enabled" type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="makeDefault(l)">Make default</button></td>
          </tr></tbody>
        </table></div>
        <form class="tx-add" @submit.prevent="addLanguage">
          <input v-model="add.code" class="form-input" required maxlength="8" placeholder="Code, e.g. nl" aria-label="Code" />
          <input v-model="add.name" class="form-input" required placeholder="Name, e.g. Dutch" aria-label="Name" />
          <input v-model="add.nativeName" class="form-input" placeholder="Own name, e.g. Nederlands" aria-label="Own name" />
          <select v-model="add.dir" class="form-input" aria-label="Direction"><option value="ltr">Left to right</option><option value="rtl">Right to left</option></select>
          <button type="submit" class="btn btn-secondary" :disabled="busy">Add language</button>
        </form>
      </section>

      <section v-if="cat" class="cms-card">
        <div class="tx-top">
          <h2 class="cms-card-title">Texts</h2>
          <select v-model="lang" class="form-input tx-sel" aria-label="Language"><option v-for="l in snap.languages" :key="l.code" :value="l.code">{{ l.name }}</option></select>
        </div>
        <div class="cms-tabs tx-sections">
          <button v-for="s in cat.sections ?? []" :key="s.id" type="button" class="cms-tab" :class="{ active: section === s.id }" @click="section = s.id">{{ s.label }}</button>
        </div>
        <p v-if="cat.sections?.find((s) => s.id === section)?.description" class="cms-muted">{{ cat.sections?.find((s) => s.id === section)?.description }}</p>
        <form class="tx-fields" @submit.prevent="save">
          <label v-for="f in fields" :key="f.key" class="tx-field">
            <span>{{ f.label }} <span v-if="snap.overrides?.[lang]?.[f.key] !== undefined" class="cms-badge changed">Changed</span></span>
            <textarea v-if="f.multiline" v-model="draft[f.key]" class="form-input" rows="3" :dir="dir" :placeholder="def(f.key)" />
            <input v-else v-model="draft[f.key]" class="form-input" :dir="dir" :placeholder="def(f.key)" />
          </label>
          <div class="tx-bar">
            <button type="button" class="btn btn-ghost" :disabled="busy" @click="reset">Reset section</button>
            <button type="submit" class="btn btn-primary" :disabled="busy || !changed">Save{{ changed ? ` (${changed})` : '' }}</button>
          </div>
        </form>
      </section>
    </template>
  </div>
</template>

<style scoped>
.tx-add { display: grid; grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr)); gap: 0.75rem; margin-top: 1rem; }
.tx-top { display: flex; justify-content: space-between; align-items: center; gap: 1rem; }
.tx-sel { max-width: 12rem; }
.tx-sections { flex-wrap: wrap; margin: 0.75rem 0; }
.tx-fields { display: grid; gap: 1rem; }
.tx-field { display: grid; gap: 0.35rem; font-size: 0.875rem; font-weight: 600; }
.tx-bar { display: flex; justify-content: flex-end; gap: 0.75rem; position: sticky; bottom: 0; background: var(--bg-card); padding: 0.75rem 0; }
</style>
