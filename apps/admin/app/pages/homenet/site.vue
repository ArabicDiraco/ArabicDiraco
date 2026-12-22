<script setup lang="ts">
import { ArrowDown, ArrowUp, ExternalLink, Image, Plus, Trash2 } from 'lucide-vue-next';
import type { Bilingual } from '~/composables/useHomeNet';

useHead({ title: 'HomeNet Look & Menu' });

interface MenuItem { id: string; label: Bilingual; href: string; on: boolean; members: boolean }
interface Card { id: string; title: Bilingual; text: Bilingual; href: string; sticker: string; image: string; on: boolean }
interface Settings {
  style: { theme: string; banner: string; title: string; corners: string; tab: string; shortcuts: boolean; sections: string[] };
  colors: { panel: string; action: string };
  bannerImage: string;
  title: Bilingual;
  logo: Bilingual;
  menu: MenuItem[];
  cards: Card[];
}
interface Answer {
  settings: Settings;
  defaults: Settings;
  options: {
    themes: { key: string; label: string; panel: string; action: string }[];
    banners: { key: string; label: string; src: string }[];
    sections: { key: string; label: string }[];
    stickers: string[];
  };
  limits: { menu: number; cards: number };
  own: { menu: Record<string, Bilingual>; cards: Record<string, { title: Bilingual; text: Bilingual }> };
}

const STICKER_NAMES: Record<string, string> = {
  advisor: 'Advisor', mortgage: 'Mortgage', saved: 'Saved homes', market: 'Market',
  lost: 'Lost', signin: 'Sign in', locked: 'Locked', broken: 'Repair', offline: 'Offline',
};

const { site, photo, problem } = useHomeNet();
const data = ref<Answer | null>(null);
const s = ref<Settings | null>(null);
const saved = ref('');
const error = ref('');
const notice = ref('');
const saving = ref(false);
const uploading = ref(false);
const askReset = ref(false);

function take(answer: Answer) {
  data.value = answer;
  s.value = structuredClone(answer.settings);
  saved.value = JSON.stringify(s.value);
}
async function load() {
  try {
    take(await $fetch<Answer>('/api/homenet/settings'));
  } catch (e) {
    error.value = problem(e);
  }
}
const dirty = computed(() => !!s.value && JSON.stringify(s.value) !== saved.value);

const linkOk = (href: string) => /^\/(?![/\\])/.test(href.trim()) || /^https?:\/\/\S+$/i.test(href.trim());
const problems = computed(() => {
  const v = s.value;
  if (!v) return [];
  const list: string[] = [];
  for (const m of v.menu) {
    if (!linkOk(m.href)) list.push('Every menu item needs a link that starts with / or https://.');
    if (!data.value!.own.menu[m.id] && !m.label.en.trim() && !m.label.ar.trim()) list.push('Every new menu item needs a name.');
  }
  for (const c of v.cards) {
    if (!linkOk(c.href)) list.push('Every card needs a link that starts with / or https://.');
    if (!data.value!.own.cards[c.id] && !c.title.en.trim() && !c.title.ar.trim()) list.push('Every new card needs a title.');
  }
  if (v.style.banner === 'custom' && !v.bannerImage) list.push('Upload a photo for the banner, or choose another banner.');
  return [...new Set(list)];
});

async function save() {
  if (!s.value || problems.value.length) return;
  saving.value = true;
  error.value = '';
  notice.value = '';
  try {
    take(await $fetch<Answer>('/api/homenet/settings', { method: 'PUT', body: s.value }));
    notice.value = 'Saved. The site shows it within a few seconds.';
  } catch (e) {
    error.value = problem(e);
  } finally {
    saving.value = false;
  }
}
function reset() {
  askReset.value = false;
  s.value = structuredClone(toRaw(data.value!.defaults));
  notice.value = 'The standard look is filled in. Press Save to use it.';
}

function move<T>(list: T[], i: number, by: number) {
  const [item] = list.splice(i, 1);
  list.splice(i + by, 0, item!);
}
const newId = () => `own-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const none = (): Bilingual => ({ en: '', ar: '' });
const addMenu = () => s.value!.menu.push({ id: newId(), label: none(), href: '/', on: true, members: false });
const addCard = () => s.value!.cards.push({ id: newId(), title: none(), text: none(), href: '/', sticker: 'advisor', image: '', on: true });

const sections = computed(() => {
  const chosen = s.value!.style.sections;
  const rest = data.value!.options.sections.map((x) => x.key).filter((k) => !chosen.includes(k));
  return [...chosen, ...rest].map((key) => ({
    key,
    on: chosen.includes(key),
    label: data.value!.options.sections.find((x) => x.key === key)?.label ?? key,
  }));
});
function toggleSection(key: string) {
  const list = s.value!.style.sections;
  s.value!.style.sections = list.includes(key) ? list.filter((k) => k !== key) : [...list, key];
}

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
        <h1 class="cms-title"><Image :size="22" /> Look &amp; Menu</h1>
        <p class="cms-desc">How HomeNet looks for visitors. Members who chose their own style keep it.</p>
      </div>
      <a :href="site" target="_blank" rel="noopener" class="btn btn-secondary"><ExternalLink :size="15" /> View HomeNet</a>
    </div>
    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>

    <template v-if="s && data">
      <section class="cms-card">
        <h2 class="cms-card-title">Banner</h2>
        <div class="hs-choices">
          <label v-for="b in data.options.banners" :key="b.key" :class="{ on: s.style.banner === b.key }">
            <input v-model="s.style.banner" type="radio" name="banner" :value="b.key" />
            <img v-if="b.key === 'custom' ? s.bannerImage : b.src" :src="photo(b.key === 'custom' ? s.bannerImage : b.src)" alt="" />
            <span v-else class="hs-empty" />
            {{ b.key === 'custom' ? 'Own photo' : b.label }}
          </label>
        </div>
        <HomenetPhotoField
          v-if="s.style.banner === 'custom'"
          :model-value="s.bannerImage ? [s.bannerImage] : []"
          :max="1"
          label="Own photo"
          @update:model-value="s.bannerImage = $event[0] ?? ''"
          @busy="uploading = $event"
        />
        <HomenetBilingualField v-model="s.title" label="Title on the banner" :max="80" />
      </section>

      <section class="cms-card">
        <h2 class="cms-card-title">Colours</h2>
        <div class="hs-choices">
          <label v-for="t in data.options.themes" :key="t.key" :class="{ on: s.style.theme === t.key }">
            <input v-model="s.style.theme" type="radio" name="theme" :value="t.key" />
            <span class="hs-colour" :style="{ background: `linear-gradient(135deg, ${t.key === 'custom' ? s.colors.panel : t.panel} 50%, ${t.key === 'custom' ? s.colors.action : t.action} 50%)` }" />
            {{ t.key === 'custom' ? 'Own colours' : t.label }}
          </label>
        </div>
        <div v-if="s.style.theme === 'custom'" class="cms-actions">
          <label class="cms-color"><input v-model="s.colors.panel" type="color" /> Search panel</label>
          <label class="cms-color"><input v-model="s.colors.action" type="color" /> Buttons and links</label>
        </div>
        <label class="cms-field hs-narrow"><span class="cms-label">Corners</span>
          <select v-model="s.style.corners" class="form-input cms-select"><option value="round">Round</option><option value="square">Straight</option></select></label>
      </section>

      <section class="cms-card">
        <h2 class="cms-card-title">Logo</h2>
        <p class="cms-card-desc">Without an upload the HomeNet logo of that language is shown.</p>
        <div class="hs-two">
          <HomenetPhotoField v-for="l in ['en', 'ar'] as const" :key="l" :model-value="s.logo[l] ? [s.logo[l]] : []" :max="1" :label="l === 'en' ? 'English logo' : 'Arabic logo'" @update:model-value="s.logo[l] = $event[0] ?? ''" @busy="uploading = $event" />
        </div>
      </section>

      <section class="cms-card">
        <div class="cms-card-title">Top menu
          <button type="button" class="btn btn-secondary btn-sm" :disabled="s.menu.length >= data.limits.menu" @click="addMenu"><Plus :size="14" /> Add item</button>
        </div>
        <p class="cms-card-desc">Empty names use the site's own text.</p>
        <div v-for="(m, i) in s.menu" :key="m.id" class="cms-row">
          <div class="cms-row-head">
            <span>{{ m.label.en || m.label.ar || data.own.menu[m.id]?.en || 'New item' }}</span>
            <button type="button" class="cms-icon-btn" aria-label="Move up" :disabled="i === 0" @click="move(s.menu, i, -1)"><ArrowUp :size="15" /></button>
            <button type="button" class="cms-icon-btn" aria-label="Move down" :disabled="i === s.menu.length - 1" @click="move(s.menu, i, 1)"><ArrowDown :size="15" /></button>
            <button type="button" class="cms-icon-btn" aria-label="Remove" @click="s.menu.splice(i, 1)"><Trash2 :size="15" /></button>
          </div>
          <div class="cms-row-body hs-stack">
            <HomenetBilingualField v-model="m.label" label="Name" :max="40" :own="data.own.menu[m.id]" />
            <label class="cms-field"><span class="cms-label">Link</span><input v-model="m.href" class="form-input" placeholder="/agents or https://…" /></label>
            <div class="cms-actions">
              <label class="cms-check-row"><input v-model="m.on" type="checkbox" /> Show</label>
              <label class="cms-check-row"><input v-model="m.members" type="checkbox" /> Only for signed-in members</label>
            </div>
          </div>
        </div>
      </section>

      <section class="cms-card">
        <div class="cms-card-title">Cards under the search box
          <button type="button" class="btn btn-secondary btn-sm" :disabled="s.cards.length >= data.limits.cards" @click="addCard"><Plus :size="14" /> Add card</button>
        </div>
        <label class="cms-check-row"><input v-model="s.style.shortcuts" type="checkbox" /> Show the cards</label>
        <div v-for="(c, i) in s.cards" :key="c.id" class="cms-row">
          <div class="cms-row-head">
            <span>{{ c.title.en || c.title.ar || data.own.cards[c.id]?.title.en || 'New card' }}</span>
            <button type="button" class="cms-icon-btn" aria-label="Move up" :disabled="i === 0" @click="move(s.cards, i, -1)"><ArrowUp :size="15" /></button>
            <button type="button" class="cms-icon-btn" aria-label="Move down" :disabled="i === s.cards.length - 1" @click="move(s.cards, i, 1)"><ArrowDown :size="15" /></button>
            <button type="button" class="cms-icon-btn" aria-label="Remove" @click="s.cards.splice(i, 1)"><Trash2 :size="15" /></button>
          </div>
          <div class="cms-row-body hs-stack">
            <HomenetBilingualField v-model="c.title" label="Title" :max="80" :own="data.own.cards[c.id]?.title" />
            <HomenetBilingualField v-model="c.text" label="Text" :max="160" :own="data.own.cards[c.id]?.text" />
            <div class="hs-two">
              <label class="cms-field"><span class="cms-label">Link</span><input v-model="c.href" class="form-input" placeholder="/news or https://…" /></label>
              <label class="cms-field"><span class="cms-label">Sticker</span>
                <select v-model="c.sticker" class="form-input cms-select"><option v-for="n in data.options.stickers" :key="n" :value="n">{{ STICKER_NAMES[n] ?? n }}</option></select></label>
            </div>
            <HomenetPhotoField :model-value="c.image ? [c.image] : []" :max="1" label="Own picture instead of the sticker" @update:model-value="c.image = $event[0] ?? ''" @busy="uploading = $event" />
            <label class="cms-check-row"><input v-model="c.on" type="checkbox" /> Show</label>
          </div>
        </div>
      </section>

      <section class="cms-card">
        <h2 class="cms-card-title">Parts of the home page, from top to bottom</h2>
        <div>
          <div v-for="(x, i) in sections" :key="x.key" class="cms-list-item">
            <label class="cms-check-row grow"><input type="checkbox" :checked="x.on" :disabled="x.key === 'listings'" @change="toggleSection(x.key)" /> {{ x.label }}</label>
            <button type="button" class="cms-icon-btn" :aria-label="`Move ${x.label} up`" :disabled="!x.on || i === 0" @click="move(s.style.sections, i, -1)"><ArrowUp :size="15" /></button>
            <button type="button" class="cms-icon-btn" :aria-label="`Move ${x.label} down`" :disabled="!x.on || i >= s.style.sections.length - 1" @click="move(s.style.sections, i, 1)"><ArrowDown :size="15" /></button>
          </div>
        </div>
      </section>

      <div class="cms-savebar">
        <span v-if="problems.length" class="cms-field-error" role="alert">{{ problems.join(' ') }}</span>
        <span v-else class="cms-muted">{{ dirty ? 'You have changes that are not saved.' : 'Everything is saved.' }}</span>
        <div class="cms-actions">
          <button type="button" class="btn btn-ghost" @click="askReset = true">Standard look</button>
          <button type="button" class="btn btn-primary" :disabled="!dirty || saving || uploading || problems.length > 0" @click="save">{{ saving ? 'Saving…' : 'Save' }}</button>
        </div>
      </div>
    </template>

    <ConfirmDialog :is-open="askReset" title="Go back to the standard look?" message="All fields on this page are filled in with the standard look. Nothing changes on the site until you save." confirm-label="Fill in" @confirm="reset" @cancel="askReset = false" />
  </div>
</template>

<style scoped>
.hs-choices { display: grid; grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr)); gap: 0.75rem; }
.hs-choices label { position: relative; display: grid; gap: 0.375rem; padding: 0.375rem 0.375rem 0.5rem; border: 2px solid var(--border); border-radius: var(--radius-lg); font-size: 0.8125rem; cursor: pointer; }
.hs-choices label.on { border-color: var(--primary); font-weight: 600; }
.hs-choices label:focus-within { box-shadow: 0 0 0 3px var(--accent-focus); }
.hs-choices input { position: absolute; opacity: 0; }
.hs-choices img, .hs-empty { width: 100%; height: 4rem; object-fit: cover; border-radius: var(--radius-md); background: var(--secondary); }
.hs-colour { height: 3rem; border-radius: var(--radius-md); }
.hs-narrow { max-width: 14rem; }
.hs-two { display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: 0.75rem; }
.hs-stack { display: grid; gap: 0.75rem; }
</style>
