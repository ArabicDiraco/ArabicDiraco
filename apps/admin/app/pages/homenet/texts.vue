<script setup lang="ts">
import { BookOpen, RotateCcw } from 'lucide-vue-next';

useHead({ title: 'HomeNet Texts' });

const LANGS = ['en', 'ar'] as const;
type Lang = (typeof LANGS)[number];
interface Item { key: string; en: string | null; ar: string | null; changed: Record<Lang, string> }
type Row = Item & { draft: Record<Lang, string>; state: '' | 'saving' | 'saved'; error: string };

const { problem } = useHomeNet();
const rows = ref<Row[]>([]);
const q = ref('');
const onlyChanged = ref(false);
const shown = ref(40);
const loading = ref(true);
const error = ref('');

const current = (r: Item, l: Lang) => r.changed[l] || r[l] || '';

onMounted(async () => {
  try {
    const { items } = await $fetch<{ items: Item[] }>('/api/homenet/texts');
    rows.value = items.map((i) => ({ ...i, draft: { en: current(i, 'en'), ar: current(i, 'ar') }, state: '', error: '' }));
  } catch (e) {
    error.value = problem(e);
  } finally {
    loading.value = false;
  }
});

const found = computed(() => {
  const words = q.value.trim().toLowerCase();
  return rows.value.filter(
    (r) =>
      (!onlyChanged.value || r.changed.en || r.changed.ar) &&
      (!words || [r.en, r.ar, r.changed.en, r.changed.ar].some((x) => x?.toLowerCase().includes(words))),
  );
});
watch([q, onlyChanged], () => (shown.value = 40));

const dirty = (r: Row) => LANGS.some((l) => r[l] !== null && r.draft[l].trim() !== current(r, l));

/** Parts such as {n} are filled in by the site; without them a number or name is missing. */
function missing(r: Row): string[] {
  return LANGS.flatMap((l) =>
    r.draft[l].trim() ? (r[l]?.match(/\{\w+\}/g) ?? []).filter((part) => !r.draft[l].includes(part)) : [],
  );
}

async function save(r: Row) {
  r.state = 'saving';
  r.error = '';
  // A text equal to the site's own, or empty, is not kept as a change.
  const value = (l: Lang) => (r.draft[l].trim() === r[l] ? '' : r.draft[l].trim());
  const body = { key: r.key, en: value('en'), ar: value('ar') };
  try {
    await $fetch('/api/homenet/texts', { method: 'PUT', body });
    r.changed = { en: body.en, ar: body.ar };
    r.draft = { en: current(r, 'en'), ar: current(r, 'ar') };
    r.state = 'saved';
  } catch (e) {
    r.state = '';
    r.error = problem(e);
  }
}
function restore(r: Row) {
  r.draft = { en: r.en ?? '', ar: r.ar ?? '' };
  save(r);
}

const leave = (e: BeforeUnloadEvent) => rows.value.some(dirty) && e.preventDefault();
onBeforeRouteLeave(() => !rows.value.some(dirty) || window.confirm('Leave without saving your changes?'));
onMounted(() => window.addEventListener('beforeunload', leave));
onBeforeUnmount(() => window.removeEventListener('beforeunload', leave));
</script>

<template>
  <div class="cms-page">
    <div>
      <h1 class="cms-title"><BookOpen :size="22" /> HomeNet Texts</h1>
      <p class="cms-desc">Every button, heading and message on the site, in English and Arabic. Keep parts like <code>{n}</code>: the site puts a number or name there.</p>
    </div>
    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div class="cms-toolbar">
      <input v-model="q" type="search" class="search-input" placeholder="Search a text…" aria-label="Search texts" />
      <label class="cms-check-row"><input v-model="onlyChanged" type="checkbox" /> Only changed</label>
      <span class="cms-muted">{{ loading ? 'Loading…' : `${found.length} texts` }}</span>
    </div>

    <form v-for="r in found.slice(0, shown)" :key="r.key" class="cms-card ht-row" @submit.prevent="save(r)">
      <label v-for="l in LANGS" :key="l" class="cms-field">
        <span class="cms-label">{{ l === 'en' ? 'English' : 'Arabic' }}</span>
        <textarea v-if="r[l] !== null" v-model="r.draft[l]" class="form-input" :dir="l === 'ar' ? 'rtl' : 'ltr'" :lang="l" :rows="Math.min(5, Math.ceil((r[l]?.length ?? 0) / 60) || 1)" maxlength="2000" @input="r.state = ''" />
        <span v-else class="cms-hint">Not used in this language.</span>
        <span v-if="r.changed[l]" class="cms-hint" :dir="l === 'ar' ? 'rtl' : 'ltr'">Was: {{ r[l] }}</span>
      </label>
      <div class="ht-foot">
        <span v-if="r.error" class="cms-field-error" role="alert">{{ r.error }}</span>
        <span v-else-if="missing(r).length" class="cms-field-error" role="alert">Missing: {{ [...new Set(missing(r))].join(' ') }}</span>
        <span v-else-if="r.state === 'saved'" class="ht-saved" role="status">Saved</span>
        <button v-if="r.changed.en || r.changed.ar" type="button" class="btn btn-ghost btn-sm" @click="restore(r)"><RotateCcw :size="14" /> Site's own text</button>
        <button type="submit" class="btn btn-primary btn-sm" :disabled="!dirty(r) || missing(r).length > 0 || r.state === 'saving'">Save</button>
      </div>
    </form>
    <button v-if="found.length > shown" type="button" class="btn btn-secondary" @click="shown += 40">Show more</button>
    <p v-if="!loading && !error && !found.length" class="cms-empty">No texts found.</p>
  </div>
</template>

<style scoped>
.ht-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr)); }
.ht-row textarea { min-height: 2.5rem; resize: vertical; }
.ht-foot { grid-column: 1 / -1; display: flex; justify-content: flex-end; align-items: center; gap: 0.75rem; }
.ht-foot > :first-child:not(button) { margin-right: auto; }
.ht-saved { font-size: 0.8125rem; color: var(--success); }
</style>
