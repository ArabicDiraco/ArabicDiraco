<script setup lang="ts">
import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2 } from 'lucide-vue-next';
import type { MobileAppAdmin, MobileAppDocument, MobileAppFeatures } from '@arabicdiraco/sdk';

useHead({ title: 'iPhone app' });

const client = useArabicDiracoClient();

const data = ref<MobileAppAdmin | null>(null);
const draft = ref<MobileAppDocument | null>(null);
const saved = ref('');
const loading = ref(true);
const saving = ref(false);
const error = ref('');
const notice = ref('');
const errors = ref<Record<string, string>>({});
const conflict = ref(false);

const MAX_TILES = 20;
const switches: { key: keyof MobileAppFeatures; label: string; hint: string }[] = [
  { key: 'login', label: 'Login', hint: 'People can log in and keep their saved stories and watchlist on every device.' },
  { key: 'radio', label: 'Radio', hint: 'Stations in the Listen tab.' },
  { key: 'podcasts', label: 'Podcasts', hint: 'Shows in the Listen tab.' },
  { key: 'stocks', label: 'Stocks', hint: 'Stocks in the Markets tab, each with its own page.' },
  { key: 'crypto', label: 'Crypto', hint: 'Coins and tokens in the Markets tab, each with its own page.' },
  { key: 'stickers', label: 'Stickers', hint: 'The sticker pack in the More tab.' },
  { key: 'wallet', label: 'Crypto wallet', hint: 'Send, swap and earn with test coins. People who already have a wallet keep seeing it.' },
  { key: 'outsideNews', label: 'News of other publishers', hint: 'Off: the app shows only our own stories.' },
];

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const viewOnly = computed(() => !data.value?.canEdit);
const dirty = computed(() => !!draft.value && JSON.stringify(draft.value) !== saved.value);
const err = (path: string) => errors.value[path];

function show(answer: MobileAppAdmin) {
  data.value = answer;
  draft.value = clone(answer.document);
  saved.value = JSON.stringify(draft.value);
  errors.value = {};
}

async function load() {
  loading.value = true;
  error.value = '';
  conflict.value = false;
  try {
    show(await client.mobileApp.get());
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}

async function save() {
  if (!draft.value || !data.value) return;
  saving.value = true;
  error.value = '';
  notice.value = '';
  errors.value = {};
  conflict.value = false;
  try {
    show(await client.mobileApp.update(clone(draft.value), data.value.revision));
    notice.value = 'Saved. The app shows it the next time someone opens it.';
  } catch (e) {
    errors.value = cmsFieldErrors(e);
    error.value = errorMessage(e);
    conflict.value = cmsErrorCode(e) === 'REVISION_CHANGED';
  } finally {
    saving.value = false;
  }
}

function discard() {
  draft.value = JSON.parse(saved.value);
  errors.value = {};
}
function restoreDefault() {
  if (!data.value) return;
  draft.value = clone(data.value.defaultDocument);
  errors.value = {};
  notice.value = 'The default settings are back in the editor. Save to use them.';
}

function move<T>(list: T[], index: number, by: number) {
  const [item] = list.splice(index, 1);
  list.splice(index + by, 0, item!);
}
function addTile() {
  draft.value?.tiles.push({ id: `t${Date.now().toString(36)}`, label: '', arabic: '', sticker: 'discover', href: '/', visible: true, group: 'lifestyle', text: '', textArabic: '' });
}

/** The headings of the More tab, in the order the app shows them. */
const GROUPS = { finance: 'Finance', entertainment: 'Entertainment', reading: 'Reading', communication: 'Communication', lifestyle: 'Lifestyle' };

// ---- preview ----
const tabs = computed(() => draft.value?.tabs.filter((t) => t.visible) ?? []);
const sections = computed(() => draft.value?.sections.filter((s) => s.visible) ?? []);
const tiles = computed(() => draft.value?.tiles.filter((t) => t.visible) ?? []);

const lists = [
  { key: 'tabs' as const, title: 'Tab bar', text: 'The tabs at the bottom, in this order.', max: 12 },
  { key: 'sections' as const, title: 'News sections', text: 'The buttons above the news. The first one, with all stories, is always there.', max: 30 },
];

onBeforeRouteLeave(() => (dirty.value && !saving.value ? window.confirm('You have unsaved changes to the app. Leave anyway?') : true));
onMounted(load);
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title">iPhone app</h1>
        <p class="cms-desc">
          What the Arabic Diraco app shows. Changes need no new version in the App Store. Stories, podcasts and radio
          stations come from their own pages in this admin.
        </p>
      </div>
      <button v-if="!viewOnly && draft" type="button" class="btn btn-secondary" :disabled="saving" @click="restoreDefault">
        <RotateCcw :size="15" /> Default settings
      </button>
    </div>

    <p v-if="error" class="cms-error">
      {{ error }}
      <button v-if="conflict" type="button" class="btn btn-secondary btn-sm" @click="load">Reload</button>
    </p>
    <p v-if="notice" class="cms-success">{{ notice }}</p>
    <p v-if="loading" class="cms-muted">Loading…</p>

    <template v-else-if="data && draft">
      <p class="cms-hint">
        <template v-if="data.isDefault">Nothing saved yet: the app shows its default.</template>
        <template v-else>Last saved {{ cmsDate(data.updatedAtUtc) }}<template v-if="data.updatedBy"> by {{ data.updatedBy }}</template>.</template>
        <template v-if="viewOnly"> You can look but not change it: that takes an administrator.</template>
      </p>

      <div class="cms-editor">
        <fieldset class="ma-main" :disabled="viewOnly || saving">
          <section v-for="l in lists" :key="l.key" class="cms-card">
            <h2 class="cms-card-title">{{ l.title }}</h2>
            <p class="cms-card-desc">{{ l.text }}</p>
            <p v-if="err(l.key)" class="cms-field-error">{{ err(l.key) }}</p>
            <div class="cms-list">
              <div v-for="(item, i) in draft[l.key]" :key="item.key" class="cms-list-item">
                <label class="cms-switch">
                  <input v-model="item.visible" type="checkbox" :disabled="l.key === 'sections' && item.key === 'all'" :aria-label="`Show ${item.label}`" />
                  <span />
                </label>
                <div class="cms-field ma-grow">
                  <input v-model="item.label" class="form-input" :maxlength="l.max" :aria-label="`Name of ${item.key}`" />
                  <span v-if="err(`${l.key}[${i}].label`)" class="cms-field-error">{{ err(`${l.key}[${i}].label`) }}</span>
                </div>
                <button type="button" class="cms-icon-btn" :disabled="i === 0" :aria-label="`Move ${item.label} up`" @click="move(draft[l.key], i, -1)"><ArrowUp :size="15" /></button>
                <button type="button" class="cms-icon-btn" :disabled="i === draft[l.key].length - 1" :aria-label="`Move ${item.label} down`" @click="move(draft[l.key], i, 1)"><ArrowDown :size="15" /></button>
              </div>
            </div>
          </section>

          <section class="cms-card">
            <h2 class="cms-card-title">On or off</h2>
            <div class="cms-list">
              <label v-for="s in switches" :key="s.key" class="cms-list-item">
                <span class="ma-grow">{{ s.label }}<small class="cms-hint ma-line">{{ s.hint }}</small></span>
                <span class="cms-switch"><input v-model="draft.features[s.key]" type="checkbox" /><span /></span>
              </label>
            </div>
          </section>

          <section class="cms-card">
            <h2 class="cms-card-title">News</h2>
            <div class="cms-field">
              <label class="cms-label" for="ma-top">Story on top <span class="cms-hint">(optional)</span></label>
              <input id="ma-top" v-model="draft.topStorySlug" class="form-input" placeholder="dubai-metro-blue-line" />
              <span class="cms-hint">The slug of one of our own stories. Empty: the newest story comes first.</span>
              <span v-if="err('topStorySlug')" class="cms-field-error">{{ err('topStorySlug') }}</span>
            </div>
            <label class="cms-check-row"><input v-model="draft.notice.visible" type="checkbox" /> Show a message above the news</label>
            <div class="ma-two">
              <div class="cms-field">
                <label class="cms-label" for="ma-notice">Message</label>
                <input id="ma-notice" v-model="draft.notice.text" class="form-input" maxlength="200" />
                <span v-if="err('notice.text')" class="cms-field-error">{{ err('notice.text') }}</span>
              </div>
              <div class="cms-field">
                <label class="cms-label" for="ma-notice-href">Opens <span class="cms-hint">(optional)</span></label>
                <input id="ma-notice-href" v-model="draft.notice.href" class="form-input" placeholder="/tv" />
                <span v-if="err('notice.href')" class="cms-field-error">{{ err('notice.href') }}</span>
              </div>
            </div>
          </section>

          <section class="cms-card">
            <h2 class="cms-card-title">
              More tab
              <button type="button" class="btn btn-secondary btn-sm" :disabled="draft.tiles.length >= MAX_TILES" @click="addTile"><Plus :size="14" /> Add tile</button>
            </h2>
            <p class="cms-card-desc">Services that open a page of the website. /Banking opens the Diraco Pay screen. The app puts them under their headings, in this order.</p>
            <p v-if="err('tiles')" class="cms-field-error">{{ err('tiles') }}</p>
            <div class="cms-rows">
              <div v-for="(t, i) in draft.tiles" :key="t.id" class="cms-row">
                <div class="cms-row-head">
                  <img :src="`/stickers/${t.sticker}.svg`" alt="" width="28" height="28" />
                  <span>{{ t.label || 'New tile' }}</span>
                  <label class="cms-switch"><input v-model="t.visible" type="checkbox" :aria-label="`Show ${t.label}`" /><span /></label>
                  <button type="button" class="cms-icon-btn" :disabled="i === 0" :aria-label="`Move ${t.label} up`" @click="move(draft.tiles, i, -1)"><ArrowUp :size="15" /></button>
                  <button type="button" class="cms-icon-btn" :disabled="i === draft.tiles.length - 1" :aria-label="`Move ${t.label} down`" @click="move(draft.tiles, i, 1)"><ArrowDown :size="15" /></button>
                  <button type="button" class="cms-icon-btn" :aria-label="`Remove ${t.label}`" @click="draft.tiles.splice(i, 1)"><Trash2 :size="15" /></button>
                </div>
                <div class="cms-row-body ma-two">
                  <div class="cms-field">
                    <label class="cms-label" :for="`ma-l-${t.id}`">Name</label>
                    <input :id="`ma-l-${t.id}`" v-model="t.label" class="form-input" maxlength="30" />
                    <span v-if="err(`tiles[${i}].label`)" class="cms-field-error">{{ err(`tiles[${i}].label`) }}</span>
                  </div>
                  <div class="cms-field">
                    <label class="cms-label" :for="`ma-a-${t.id}`">Arabic name</label>
                    <input :id="`ma-a-${t.id}`" v-model="t.arabic" class="form-input" dir="rtl" lang="ar" maxlength="30" />
                    <span v-if="err(`tiles[${i}].arabic`)" class="cms-field-error">{{ err(`tiles[${i}].arabic`) }}</span>
                  </div>
                  <div class="cms-field">
                    <label class="cms-label" :for="`ma-h-${t.id}`">Opens</label>
                    <input :id="`ma-h-${t.id}`" v-model="t.href" class="form-input" maxlength="500" />
                    <span v-if="err(`tiles[${i}].href`)" class="cms-field-error">{{ err(`tiles[${i}].href`) }}</span>
                  </div>
                  <div class="cms-field">
                    <label class="cms-label" :for="`ma-s-${t.id}`">Sticker</label>
                    <select :id="`ma-s-${t.id}`" v-model="t.sticker" class="form-input cms-select">
                      <option v-for="s in data.stickers" :key="s" :value="s">{{ s }}</option>
                    </select>
                    <span v-if="err(`tiles[${i}].sticker`)" class="cms-field-error">{{ err(`tiles[${i}].sticker`) }}</span>
                  </div>
                  <div class="cms-field">
                    <label class="cms-label" :for="`ma-t-${t.id}`">Short line</label>
                    <input :id="`ma-t-${t.id}`" v-model="t.text" class="form-input" maxlength="60" />
                    <span v-if="err(`tiles[${i}].text`)" class="cms-field-error">{{ err(`tiles[${i}].text`) }}</span>
                  </div>
                  <div class="cms-field">
                    <label class="cms-label" :for="`ma-u-${t.id}`">Arabic short line</label>
                    <input :id="`ma-u-${t.id}`" v-model="t.textArabic" class="form-input" dir="rtl" lang="ar" maxlength="60" />
                    <span v-if="err(`tiles[${i}].textArabic`)" class="cms-field-error">{{ err(`tiles[${i}].textArabic`) }}</span>
                  </div>
                  <div class="cms-field">
                    <label class="cms-label" :for="`ma-g-${t.id}`">Heading</label>
                    <select :id="`ma-g-${t.id}`" v-model="t.group" class="form-input cms-select">
                      <option :value="null">Let the app choose</option>
                      <option v-for="(name, key) in GROUPS" :key="key" :value="key">{{ name }}</option>
                    </select>
                    <span v-if="err(`tiles[${i}].group`)" class="cms-field-error">{{ err(`tiles[${i}].group`) }}</span>
                  </div>
                </div>
              </div>
              <p v-if="!draft.tiles.length" class="cms-muted">No tiles.</p>
            </div>
          </section>

          <section class="cms-card">
            <h2 class="cms-card-title">Diraco Pay</h2>
            <p class="cms-card-desc">Its screen in the app has one button, which opens the App Store.</p>
            <div class="cms-field">
              <label class="cms-label" for="ma-pay">App Store address of Diraco Pay</label>
              <input id="ma-pay" v-model="draft.payAppUrl" class="form-input" type="url" placeholder="https://apps.apple.com/app/id…" />
              <span class="cms-hint">Empty: the button says "Coming soon to the App Store".</span>
              <span v-if="err('payAppUrl')" class="cms-field-error">{{ err('payAppUrl') }}</span>
            </div>
          </section>

          <section class="cms-card">
            <h2 class="cms-card-title">Colour</h2>
            <div class="cms-field">
              <label class="cms-label" for="ma-color">Buttons and the chosen tab</label>
              <div class="cms-color">
                <input v-model="draft.accentColor" type="color" aria-label="Pick a colour" />
                <input id="ma-color" v-model="draft.accentColor" class="form-input" maxlength="7" />
              </div>
              <span v-if="err('accentColor')" class="cms-field-error">{{ err('accentColor') }}</span>
            </div>
          </section>

          <section class="cms-card">
            <h2 class="cms-card-title">Updates and maintenance</h2>
            <div class="ma-two">
              <div class="cms-field">
                <label class="cms-label" for="ma-version">Oldest version that still works <span class="cms-hint">(optional)</span></label>
                <input id="ma-version" v-model="draft.minimumVersion" class="form-input" placeholder="1.2" />
                <span class="cms-hint">Older versions show only an update button.</span>
                <span v-if="err('minimumVersion')" class="cms-field-error">{{ err('minimumVersion') }}</span>
              </div>
              <div class="cms-field">
                <label class="cms-label" for="ma-update">App Store address of this app</label>
                <input id="ma-update" v-model="draft.updateUrl" class="form-input" type="url" placeholder="https://apps.apple.com/app/id…" />
                <span v-if="err('updateUrl')" class="cms-field-error">{{ err('updateUrl') }}</span>
              </div>
            </div>
            <label class="cms-check-row"><input v-model="draft.maintenance.on" type="checkbox" /> Close the app for maintenance</label>
            <div class="cms-field">
              <label class="cms-label" for="ma-maintenance">Message while it is closed</label>
              <input id="ma-maintenance" v-model="draft.maintenance.message" class="form-input" maxlength="200" placeholder="We're back at 14:00." />
              <span v-if="err('maintenance.message')" class="cms-field-error">{{ err('maintenance.message') }}</span>
            </div>
            <p v-if="draft.maintenance.on" class="cms-warning">After saving, everyone sees only this message in the app.</p>
          </section>
        </fieldset>

        <aside class="cms-side" aria-label="Preview">
          <div class="ma-phone" :style="{ '--accent-app': draft.accentColor }">
            <template v-if="draft.maintenance.on">
              <div class="ma-closed">
                <img src="/stickers/sleepy.svg" alt="" width="96" height="96" />
                <strong>Back soon</strong>
                <span>{{ draft.maintenance.message }}</span>
              </div>
            </template>
            <template v-else>
              <p v-if="draft.notice.visible" class="ma-notice">{{ draft.notice.text || 'Message' }}</p>
              <div class="ma-chips"><span v-for="(s, i) in sections" :key="s.key" :class="{ on: i === 0 }">{{ s.label }}</span></div>
              <div class="ma-tiles">
                <div v-for="t in tiles" :key="t.id">
                  <img :src="`/stickers/${t.sticker}.svg`" alt="" width="40" height="40" />
                  <strong>{{ t.label }}</strong>
                  <small lang="ar">{{ t.arabic }}</small>
                </div>
              </div>
              <div class="ma-tabs"><span v-for="(t, i) in tabs" :key="t.key" :class="{ on: i === 0 }">{{ t.label }}</span></div>
            </template>
          </div>
          <p class="cms-hint">Sections, More tiles and tabs as the app shows them.</p>
        </aside>
      </div>

      <div v-if="!viewOnly && dirty" class="cms-savebar">
        <span class="cms-hint">Unsaved changes</span>
        <div class="cms-actions">
          <button type="button" class="btn btn-secondary" :disabled="saving" @click="discard">Discard</button>
          <button type="button" class="btn btn-primary" :disabled="saving" @click="save">{{ saving ? 'Saving…' : 'Save' }}</button>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.ma-main { display: flex; flex-direction: column; gap: 1.25rem; min-width: 0; border: 0; margin: 0; padding: 0; }
.ma-grow { flex: 1; min-width: 0; }
.ma-line { display: block; }
.ma-two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.75rem 1rem; }
.cms-row-head > img { flex-shrink: 0; }
.cms-row-head > .cms-switch { margin: 0 0.375rem; }

.ma-phone { display: flex; flex-direction: column; gap: 0.75rem; height: 34rem; padding: 1.25rem 0.875rem 0.75rem; border: 6px solid #121417; border-radius: 2.25rem; background: #fff; color: #121417; overflow: hidden; }
.ma-notice { margin: 0; padding: 0.5rem 0.75rem; border-radius: 0.75rem; background: #f4f4f6; font-size: 0.75rem; overflow-wrap: anywhere; }
.ma-chips { display: flex; gap: 0.375rem; overflow: hidden; flex-shrink: 0; }
.ma-chips span { padding: 0.25rem 0.625rem; border-radius: 999px; background: #f4f4f6; font-size: 0.6875rem; font-weight: 600; white-space: nowrap; }
.ma-chips .on { background: var(--accent-app); color: #fff; }
.ma-tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; flex: 1; min-height: 0; overflow: auto; align-content: start; }
.ma-tiles div { display: flex; flex-direction: column; padding: 0.625rem; border-radius: 0.875rem; background: #f4f4f6; font-size: 0.75rem; }
.ma-tiles small { color: #6b7079; }
.ma-tabs { display: flex; justify-content: space-around; padding: 0.625rem 0.25rem; border-radius: 999px; background: #f4f4f6; font-size: 0.625rem; font-weight: 600; color: #6b7079; }
.ma-tabs .on { color: var(--accent-app); }
.ma-closed { margin: auto; display: flex; flex-direction: column; align-items: center; gap: 0.375rem; text-align: center; font-size: 0.8125rem; }
@media (max-width: 760px) { .ma-two { grid-template-columns: minmax(0, 1fr); } }
</style>
