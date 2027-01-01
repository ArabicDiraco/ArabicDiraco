<script setup lang="ts">
import { ExternalLink, FileText } from 'lucide-vue-next';

useHead({ title: 'Telebey Website Editor' });

interface Item { key: string; en: string; ar: string; edited: boolean }
interface Slot { key: string; name: string; original: string; current: string; edited: boolean; choices?: { name: string; file: string }[] }
interface View { groups: { page: string; items: Item[] }[]; media: Slot[]; sections: { key: string; name: string; shown: boolean }[] }

const PICTURES = 'Pictures and video';
const SECTIONS = 'Home page sections';

const { site, problem } = useTelebey();
const view = ref<View | null>(null);
const page = ref('Home');
const search = ref('');
const error = ref('');
const notice = ref('');
const busy = ref('');
const drafts = ref<Record<string, { en: string; ar: string }>>({});

async function load() {
  try {
    view.value = await $fetch<View>('/api/telebey/content');
    drafts.value = Object.fromEntries(view.value.groups.flatMap((g) => g.items.map((i) => [i.key, { en: i.en, ar: i.ar }])));
    error.value = '';
  } catch (e) {
    error.value = problem(e);
  }
}

const items = computed(() => {
  const q = search.value.trim().toLowerCase();
  const groups = view.value?.groups ?? [];
  if (q) return groups.flatMap((g) => g.items).filter((i) => `${i.key} ${i.en} ${i.ar}`.toLowerCase().includes(q)).slice(0, 100);
  return groups.find((g) => g.page === page.value)?.items ?? [];
});
const changed = (i: Item) => drafts.value[i.key]?.en !== i.en || drafts.value[i.key]?.ar !== i.ar;
const unsaved = computed(() => (view.value?.groups ?? []).flatMap((g) => g.items).filter(changed));

const put = (kind: string, key: string, value: string) => $fetch('/api/telebey/content', { method: 'PUT', body: { kind, key, value } });

async function saveAll() {
  busy.value = 'text';
  error.value = '';
  let saved = 0;
  try {
    for (const i of unsaved.value) {
      const d = drafts.value[i.key]!;
      if (d.en !== i.en) { await put('en', i.key, d.en); i.en = d.en.trim() || i.key; d.en = i.en; }
      if (d.ar !== i.ar) { await put('ar', i.key, d.ar); i.ar = d.ar.trim(); d.ar = i.ar; }
      i.edited = true;
      saved++;
    }
    notice.value = `${saved} ${saved === 1 ? 'text' : 'texts'} saved. The website shows them now.`;
    await load();
  } catch (e) {
    error.value = problem(e);
  } finally {
    busy.value = '';
  }
}

async function reset(i: Item) {
  busy.value = i.key;
  try {
    await put('en', i.key, '');
    await put('ar', i.key, '');
    // Only this text goes back; other unsaved typing stays.
    const fresh = await $fetch<View>('/api/telebey/content');
    const now = fresh.groups.flatMap((g) => g.items).find((x) => x.key === i.key);
    if (now) { Object.assign(i, now); drafts.value[i.key] = { en: now.en, ar: now.ar }; }
    notice.value = 'Back to the original text.';
  } catch (e) {
    error.value = problem(e);
  } finally {
    busy.value = '';
  }
}

async function upload(slot: Slot, e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  busy.value = slot.key;
  error.value = '';
  try {
    if (file.size > 25 * 1024 * 1024) throw { data: { error: 'That file is too big. Use one under 25 MB.' } };
    const { url } = await $fetch<{ url: string }>('/api/telebey/media', { method: 'POST', body: file, headers: { 'content-type': 'application/octet-stream' } });
    await put('media', slot.key, url);
    slot.current = url;
    slot.edited = true;
    notice.value = `${slot.name} changed.`;
  } catch (err) {
    error.value = problem(err);
  } finally {
    input.value = '';
    busy.value = '';
  }
}
/** One of our own pictures or films. */
async function choose(slot: Slot, file: string) {
  busy.value = slot.key;
  error.value = '';
  try {
    await put('media', slot.key, file === slot.original ? '' : file);
    slot.current = file;
    slot.edited = file !== slot.original;
    notice.value = `${slot.name} changed.`;
  } catch (e) {
    error.value = problem(e);
  } finally {
    busy.value = '';
  }
}
async function toggle(s: { key: string; name: string; shown: boolean }) {
  try {
    await put('hidden', s.key, s.shown ? '1' : '');
    s.shown = !s.shown;
    notice.value = `${s.name} is now ${s.shown ? 'shown' : 'hidden'}.`;
  } catch (e) {
    error.value = problem(e);
  }
}

const src = (url: string) => (url.startsWith('/') ? site + url : url);
const isVideo = (url: string) => /\.(mp4|webm)$/i.test(url);

onBeforeRouteLeave(() => !unsaved.value.length || confirm('Leave without saving your changes?'));
onMounted(load);
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><FileText :size="22" /> Website text and pictures</h1>
        <p class="cms-desc">Every text on Telebey, in English and Arabic. Clear a box to go back to the original.</p>
      </div>
      <div class="ed-top">
        <a :href="`${site}/en`" target="_blank" rel="noopener" class="btn btn-secondary"><ExternalLink :size="15" /> English site</a>
        <a :href="`${site}/ar`" target="_blank" rel="noopener" class="btn btn-secondary"><ExternalLink :size="15" /> Arabic site</a>
      </div>
    </div>

    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>
    <p v-if="!view && !error" class="cms-muted">Loading…</p>

    <div v-if="view" class="ed">
      <div class="ed-side">
        <input v-model="search" type="search" class="form-input" placeholder="Search all texts" aria-label="Search all texts" />
        <nav aria-label="Pages">
          <button v-for="name in [SECTIONS, PICTURES, ...view.groups.map((g) => g.page)]" :key="name" type="button" :aria-current="!search && page === name ? 'page' : undefined" @click="((page = name), (search = ''))">{{ name }}</button>
        </nav>
      </div>

      <div class="ed-main">
        <template v-if="!search && page === SECTIONS">
          <label v-for="s in view.sections" :key="s.key" class="cms-card ed-row"><input type="checkbox" :checked="s.shown" @change="toggle(s)" /> {{ s.name }}</label>
        </template>

        <template v-else-if="!search && page === PICTURES">
          <p class="cms-muted">PNG, JPG, WebP, GIF, MP4 or WebM, up to 25 MB. Product pictures are under Shop &amp; Stores.</p>
          <div v-for="m in view.media" :key="m.key" class="cms-card ed-pic">
            <video v-if="isVideo(m.current)" :src="src(m.current)" muted controls preload="metadata"></video>
            <img v-else :src="src(m.current)" alt="" />
            <div>
              <strong>{{ m.name }}</strong>
              <label class="cms-field"><span class="cms-label">{{ busy === m.key ? 'Uploading…' : 'Replace with' }}</span><input type="file" accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm" class="form-input" :disabled="!!busy" @change="upload(m, $event)" /></label>
              <div v-if="m.choices" class="ed-ours" role="group" :aria-label="`Our own for ${m.name}`">
                <button v-for="c in m.choices" :key="c.file" type="button" class="btn btn-sm" :class="m.current === c.file ? 'btn-primary' : 'btn-secondary'" :aria-pressed="m.current === c.file" :disabled="!!busy" @click="choose(m, c.file)">{{ c.name }}</button>
              </div>
              <button v-else-if="m.edited" type="button" class="btn btn-secondary btn-sm" :disabled="!!busy" @click="choose(m, m.original)">Use the original</button>
            </div>
          </div>
        </template>

        <template v-else>
          <div v-for="i in items" :key="i.key" class="cms-card ed-text">
            <label class="cms-field"><span class="cms-label">English</span><textarea v-model="drafts[i.key]!.en" class="form-input" :rows="Math.min(6, Math.ceil(i.en.length / 55))"></textarea></label>
            <label class="cms-field"><span class="cms-label">Arabic</span><textarea v-model="drafts[i.key]!.ar" dir="rtl" lang="ar" class="form-input" :rows="Math.min(6, Math.ceil(i.en.length / 55))"></textarea></label>
            <button v-if="i.edited" type="button" class="btn btn-secondary btn-sm" :disabled="!!busy" @click="reset(i)">Back to original</button>
          </div>
          <p v-if="!items.length" class="cms-muted">No text found.</p>
        </template>
      </div>
    </div>

    <div v-if="unsaved.length" class="ed-save">
      <span>{{ unsaved.length }} unsaved</span>
      <button type="button" class="btn btn-primary" :disabled="!!busy" @click="saveAll">{{ busy === 'text' ? 'Saving…' : 'Save changes' }}</button>
    </div>
  </div>
</template>

<style scoped>
.ed-top { display: flex; flex-wrap: wrap; gap: 0.6rem; }
.ed { display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 1.25rem; align-items: start; }
.ed-side { position: sticky; top: 1rem; display: grid; gap: 0.75rem; }
.ed-side nav { display: grid; max-height: 70vh; overflow-y: auto; }
.ed-side nav button { padding: 0.5rem 0.7rem; border: 0; border-radius: 8px; background: none; color: inherit; font: inherit; text-align: start; cursor: pointer; }
.ed-side nav button:hover { background: var(--color-bg-subtle, #f3f4f6); }
.ed-side nav button[aria-current] { background: var(--color-primary, #1877f2); color: #fff; }
.ed-main { display: grid; gap: 0.75rem; padding-bottom: 5rem; }
.ed-text { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem 1rem; }
.ed-text .btn { justify-self: start; }
.ed-row { display: flex; align-items: center; gap: 0.7rem; cursor: pointer; }
.ed-pic { display: grid; grid-template-columns: 200px minmax(0, 1fr); gap: 1.25rem; align-items: center; }
.ed-pic > div { display: grid; gap: 0.6rem; justify-items: start; }
.ed-pic img, .ed-pic video { width: 200px; height: 130px; object-fit: contain; border-radius: 8px; background: var(--color-bg-subtle, #f3f4f6); }
.ed-ours { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.ed-save { position: sticky; bottom: 1rem; display: flex; justify-content: flex-end; align-items: center; gap: 1rem; padding: 0.8rem 1rem; border: 1px solid var(--color-border, #e5e7eb); border-radius: 12px; background: var(--color-bg-card, #fff); }
@media (max-width: 860px) {
  .ed, .ed-text, .ed-pic { grid-template-columns: minmax(0, 1fr); }
  .ed-side { position: static; }
  .ed-side nav { display: flex; max-height: none; overflow-x: auto; }
  .ed-side nav button { white-space: nowrap; }
}
</style>
