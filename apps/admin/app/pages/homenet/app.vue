<script setup lang="ts">
import { ArrowDown, ArrowUp, Smartphone } from 'lucide-vue-next';
import type { Bilingual } from '~/composables/useHomeNet';

useHead({ title: 'HomeNet Phone App' });

interface Page { id: string; title: Bilingual; text: Bilingual; image: string; on: boolean }
interface Settings {
  open: boolean;
  message: Bilingual;
  minBuild: number;
  updateUrl: string;
  notice: Bilingual;
  parts: Record<string, boolean>;
  welcome: Page[];
  ownLook: boolean;
  look: {
    style: { theme: string; banner: string; title: string; corners: string; tab: string; shortcuts: boolean; sections: string[] };
    colors: { panel: string; action: string };
    bannerImage: string;
    title: Bilingual;
  };
}
interface Answer {
  settings: Settings;
  defaults: Settings;
  options: {
    themes: { key: string; label: string; panel: string; action: string }[];
    banners: { key: string; label: string; src: string }[];
    sections: { key: string; label: string }[];
  };
  parts: { key: string; label: string }[];
  welcome: Record<string, { label: string; title: Bilingual; text: Bilingual }>;
  traffic: { since: string; last: string; total: number; builds: { build: number; count: number }[] };
}

const { photo, problem } = useHomeNet();
const data = ref<Answer | null>(null);
const s = ref<Settings | null>(null);
const saved = ref('');
const error = ref('');
const notice = ref('');
const saving = ref(false);
const uploading = ref(false);
const askReset = ref(false);
const askClose = ref(false);

function take(answer: Answer) {
  data.value = answer;
  s.value = structuredClone(answer.settings);
  saved.value = JSON.stringify(s.value);
}
async function load() {
  try {
    take(await $fetch<Answer>('/api/homenet/app-settings'));
  } catch (e) {
    error.value = problem(e);
  }
}
const dirty = computed(() => !!s.value && JSON.stringify(s.value) !== saved.value);
const problems = computed(() => {
  const v = s.value;
  if (!v) return [];
  const list: string[] = [];
  if (!Number.isInteger(v.minBuild) || v.minBuild < 0) list.push('The oldest version is a whole number, or 0.');
  if (v.updateUrl.trim() && !/^https:\/\/\S+$/i.test(v.updateUrl.trim())) list.push('The update address starts with https://.');
  if (v.ownLook && v.look.style.banner === 'custom' && !v.look.bannerImage) list.push('Upload a photo for the banner, or choose another banner.');
  return list;
});

async function save(sure = false) {
  if (!s.value || problems.value.length) return;
  if (!sure && !s.value.open && data.value!.settings.open) return void (askClose.value = true);
  askClose.value = false;
  saving.value = true;
  error.value = '';
  notice.value = '';
  try {
    take(await $fetch<Answer>('/api/homenet/app-settings', { method: 'PUT', body: s.value }));
    notice.value = 'Saved. The app shows it the next time it is opened or refreshed.';
  } catch (e) {
    error.value = problem(e);
  } finally {
    saving.value = false;
  }
}
function reset() {
  askReset.value = false;
  s.value = structuredClone(toRaw(data.value!.defaults));
  notice.value = 'The standard app is filled in. Press Save to use it.';
}

function move<T>(list: T[], i: number, by: number) {
  const [item] = list.splice(i, 1);
  list.splice(i + by, 0, item!);
}
const sections = computed(() => {
  const chosen = s.value!.look.style.sections;
  const rest = data.value!.options.sections.map((x) => x.key).filter((k) => !chosen.includes(k));
  return [...chosen, ...rest].map((key) => ({
    key,
    on: chosen.includes(key),
    label: data.value!.options.sections.find((x) => x.key === key)?.label ?? key,
  }));
});
function toggleSection(key: string) {
  const list = s.value!.look.style.sections;
  s.value!.look.style.sections = list.includes(key) ? list.filter((k) => k !== key) : [...list, key];
}
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

const leave = (e: BeforeUnloadEvent) => dirty.value && e.preventDefault();
onBeforeRouteLeave(() => !dirty.value || window.confirm('Leave without saving your changes?'));
onMounted(() => {
  load();
  window.addEventListener('beforeunload', leave);
});
onBeforeUnmount(() => window.removeEventListener('beforeunload', leave));
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><Smartphone :size="22" /> Phone App</h1>
        <p class="cms-desc">
          The app gets everything from HomeNet: homes, advisors, news, texts and these settings.
          Change them here or on their own page: <NuxtLink to="/homenet">Properties</NuxtLink>, <NuxtLink to="/homenet/agents">Agents</NuxtLink>,
          <NuxtLink to="/homenet/news">News</NuxtLink>, <NuxtLink to="/homenet/site">Cards</NuxtLink> and <NuxtLink to="/homenet/texts">Texts</NuxtLink>.
        </p>
      </div>
    </div>
    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>

    <template v-if="s && data">
      <section class="cms-card">
        <h2 class="cms-card-title">API gate</h2>
        <p class="cms-card-desc">
          Every request of the app passes this gate.
          <template v-if="data.traffic.last">
            Last contact {{ when(data.traffic.last) }}. {{ data.traffic.total }} times since {{ when(data.traffic.since) }}
            ({{ data.traffic.builds.map((b) => `${b.build ? `version ${b.build}` : 'no version'}: ${b.count}`).join(', ') }}).
          </template>
          <template v-else>No app has asked for data since {{ when(data.traffic.since) }}.</template>
        </p>
        <label class="cms-check-row"><input v-model="s.open" type="checkbox" /> The app is open</label>
        <HomenetBilingualField v-if="!s.open" v-model="s.message" label="Text while it is closed" :max="300" />
        <div class="ha-two">
          <label class="cms-field"><span class="cms-label">Oldest version that may come in</span>
            <input v-model.number="s.minBuild" type="number" min="0" step="1" class="form-input" />
            <span class="cms-hint">The number after the + of the version, such as 4 for 2.2.0+4. With 0 every version may come in.</span></label>
          <label class="cms-field"><span class="cms-label">Address of the newest version</span>
            <input v-model="s.updateUrl" type="url" class="form-input" placeholder="https://…" />
            <span class="cms-hint">Older versions show an update button that goes here.</span></label>
        </div>
      </section>

      <section class="cms-card">
        <h2 class="cms-card-title">Message on the home page</h2>
        <p class="cms-card-desc">Stands under the search bar. Empty: no message.</p>
        <HomenetBilingualField v-model="s.notice" label="Message" :max="200" />
      </section>

      <section class="cms-card">
        <h2 class="cms-card-title">Parts of the app</h2>
        <div class="ha-parts">
          <label v-for="p in data.parts" :key="p.key" class="cms-check-row"><input v-model="s.parts[p.key]" type="checkbox" /> {{ p.label }}</label>
        </div>
      </section>

      <section v-if="s.parts.welcome" class="cms-card">
        <h2 class="cms-card-title">Welcome pages</h2>
        <p class="cms-card-desc">People see these once. Empty texts use the app's own text.</p>
        <div v-for="(p, i) in s.welcome" :key="p.id" class="cms-row">
          <div class="cms-row-head">
            <span>{{ data.welcome[p.id]?.label }}</span>
            <button type="button" class="cms-icon-btn" aria-label="Move up" :disabled="i === 0" @click="move(s.welcome, i, -1)"><ArrowUp :size="15" /></button>
            <button type="button" class="cms-icon-btn" aria-label="Move down" :disabled="i === s.welcome.length - 1" @click="move(s.welcome, i, 1)"><ArrowDown :size="15" /></button>
          </div>
          <div class="cms-row-body ha-stack">
            <HomenetBilingualField v-model="p.title" label="Title" :max="60" :own="data.welcome[p.id]?.title" />
            <HomenetBilingualField v-model="p.text" label="Text" :max="200" :own="data.welcome[p.id]?.text" />
            <HomenetPhotoField :model-value="p.image ? [p.image] : []" :max="1" label="Own photo instead of the moving picture" @update:model-value="p.image = $event[0] ?? ''" @busy="uploading = $event" />
            <label class="cms-check-row"><input v-model="p.on" type="checkbox" /> Show</label>
          </div>
        </div>
      </section>

      <section class="cms-card">
        <h2 class="cms-card-title">Look</h2>
        <label class="cms-check-row"><input v-model="s.ownLook" type="checkbox" /> The app has its own look</label>
        <p v-if="!s.ownLook" class="cms-card-desc">The app now looks like the site: see <NuxtLink to="/homenet/site">Look &amp; Menu</NuxtLink>.</p>
        <div v-else class="ha-stack">
          <span class="cms-label">Banner</span>
          <div class="ha-choices">
            <label v-for="b in data.options.banners" :key="b.key" :class="{ on: s.look.style.banner === b.key }">
              <input v-model="s.look.style.banner" type="radio" name="banner" :value="b.key" />
              <img v-if="b.key === 'custom' ? s.look.bannerImage : b.src" :src="photo(b.key === 'custom' ? s.look.bannerImage : b.src)" alt="" />
              <span v-else class="ha-empty" />
              {{ b.key === 'custom' ? 'Own photo' : b.label }}
            </label>
          </div>
          <HomenetPhotoField v-if="s.look.style.banner === 'custom'" :model-value="s.look.bannerImage ? [s.look.bannerImage] : []" :max="1" label="Own photo" @update:model-value="s.look.bannerImage = $event[0] ?? ''" @busy="uploading = $event" />
          <HomenetBilingualField v-model="s.look.title" label="Title on the banner" :max="80" />
          <span class="cms-label">Colours</span>
          <div class="ha-choices">
            <label v-for="t in data.options.themes" :key="t.key" :class="{ on: s.look.style.theme === t.key }">
              <input v-model="s.look.style.theme" type="radio" name="theme" :value="t.key" />
              <span class="ha-colour" :style="{ background: `linear-gradient(135deg, ${t.key === 'custom' ? s.look.colors.panel : t.panel} 50%, ${t.key === 'custom' ? s.look.colors.action : t.action} 50%)` }" />
              {{ t.key === 'custom' ? 'Own colours' : t.label }}
            </label>
          </div>
          <div v-if="s.look.style.theme === 'custom'" class="cms-actions">
            <label class="cms-color"><input v-model="s.look.colors.panel" type="color" /> Search button</label>
            <label class="cms-color"><input v-model="s.look.colors.action" type="color" /> Buttons and links</label>
          </div>
          <label class="cms-field ha-narrow"><span class="cms-label">Corners</span>
            <select v-model="s.look.style.corners" class="form-input cms-select"><option value="round">Round</option><option value="square">Straight</option></select></label>
          <label class="cms-check-row"><input v-model="s.look.style.shortcuts" type="checkbox" /> Show the row of cards</label>
          <span class="cms-label">Parts of the home page, from top to bottom</span>
          <div>
            <div v-for="(x, i) in sections" :key="x.key" class="cms-list-item">
              <label class="cms-check-row grow"><input type="checkbox" :checked="x.on" :disabled="x.key === 'listings'" @change="toggleSection(x.key)" /> {{ x.label }}</label>
              <button type="button" class="cms-icon-btn" :aria-label="`Move ${x.label} up`" :disabled="!x.on || i === 0" @click="move(s.look.style.sections, i, -1)"><ArrowUp :size="15" /></button>
              <button type="button" class="cms-icon-btn" :aria-label="`Move ${x.label} down`" :disabled="!x.on || i >= s.look.style.sections.length - 1" @click="move(s.look.style.sections, i, 1)"><ArrowDown :size="15" /></button>
            </div>
          </div>
        </div>
      </section>

      <div class="cms-savebar">
        <span v-if="problems.length" class="cms-field-error" role="alert">{{ problems.join(' ') }}</span>
        <span v-else class="cms-muted">{{ dirty ? 'You have changes that are not saved.' : 'Everything is saved.' }}</span>
        <div class="cms-actions">
          <button type="button" class="btn btn-ghost" @click="askReset = true">Standard app</button>
          <button type="button" class="btn btn-primary" :disabled="!dirty || saving || uploading || problems.length > 0" @click="save()">{{ saving ? 'Saving…' : 'Save' }}</button>
        </div>
      </div>
    </template>

    <ConfirmDialog :is-open="askReset" title="Go back to the standard app?" message="All fields on this page are filled in with the standard app. Nothing changes until you save." confirm-label="Fill in" @confirm="reset" @cancel="askReset = false" />
    <ConfirmDialog :is-open="askClose" title="Close the app?" message="Everyone who opens the app sees only your text until you open it again. The site stays open." confirm-label="Close the app" @confirm="save(true)" @cancel="askClose = false" />
  </div>
</template>

<style scoped>
.ha-choices { display: grid; grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr)); gap: 0.75rem; }
.ha-choices label { position: relative; display: grid; gap: 0.375rem; padding: 0.375rem 0.375rem 0.5rem; border: 2px solid var(--border); border-radius: var(--radius-lg); font-size: 0.8125rem; cursor: pointer; }
.ha-choices label.on { border-color: var(--primary); font-weight: 600; }
.ha-choices label:focus-within { box-shadow: 0 0 0 3px var(--accent-focus); }
.ha-choices input { position: absolute; opacity: 0; }
.ha-choices img, .ha-empty { width: 100%; height: 4rem; object-fit: cover; border-radius: var(--radius-md); background: var(--secondary); }
.ha-colour { height: 3rem; border-radius: var(--radius-md); }
.ha-narrow { max-width: 14rem; }
.ha-two, .ha-parts { display: grid; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); gap: 0.75rem; }
.ha-stack { display: grid; gap: 0.75rem; }
</style>
