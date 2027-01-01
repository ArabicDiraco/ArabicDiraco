<script setup lang="ts">
import { CheckCircle2, CircleAlert, CircleDot, RefreshCw, Rocket } from 'lucide-vue-next';

useHead({ title: 'Telebey Go Live' });

interface Check { name: string; state: 'ok' | 'must' | 'should'; text: string; to?: string }
interface Company { name: string; address: string; registration: string; tax: string; email: string; phone: string }
interface State {
  checks: Check[]; company: Company; mailOn: boolean;
  waiting: { country: string; name: string; people: number; open: boolean; busy: boolean }[];
}

const { problem } = useTelebey();
const data = ref<State | null>(null);
const company = ref<Company>({ name: '', address: '', registration: '', tax: '', email: '', phone: '' });
const busy = ref(true);
const error = ref('');
const notice = ref('');
const telling = ref('');

const lists = computed(() => [
  { state: 'must' as const, title: 'Before you open', icon: CircleAlert },
  { state: 'should' as const, title: 'Better with', icon: CircleDot },
  { state: 'ok' as const, title: 'Done', icon: CheckCircle2 },
].map((l) => ({ ...l, items: (data.value?.checks ?? []).filter((c) => c.state === l.state) })));

const fields: { key: keyof Company; label: string; hint?: string; wide?: boolean }[] = [
  { key: 'name', label: 'Company name', hint: 'As it is registered, for example Telebey OÜ', wide: true },
  { key: 'address', label: 'Address', wide: true },
  { key: 'registration', label: 'Company number' },
  { key: 'tax', label: 'Tax number' },
  { key: 'email', label: 'Email for customers' },
  { key: 'phone', label: 'Phone for customers' },
];

async function run(job: () => Promise<string | void>) {
  busy.value = true;
  error.value = '';
  notice.value = '';
  try {
    notice.value = (await job()) || '';
    data.value = await $fetch<State>('/api/telebey/golive');
    company.value = { ...data.value.company };
  } catch (e) {
    error.value = problem(e);
  } finally {
    busy.value = false;
  }
}
const save = () => run(async () => {
  await $fetch('/api/telebey/company', { method: 'PUT', body: company.value });
  return 'Saved. The website shows these details now.';
});
const tell = (country: string) => run(async () => {
  telling.value = '';
  const { sending } = await $fetch<{ sending: number }>('/api/telebey/waitlist', { method: 'POST', body: { country } });
  return `Writing to ${sending} ${sending === 1 ? 'person' : 'people'}. Each one leaves the list once their email is sent.`;
});
onMounted(() => run(async () => {}));
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><Rocket :size="22" /> Go live</h1>
        <p class="cms-desc">What still has to happen before customers can come. The site checks this itself each time you open this page.</p>
      </div>
      <button type="button" class="btn btn-secondary" :disabled="busy" @click="run(async () => {})"><RefreshCw :size="15" /> Check again</button>
    </div>
    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>
    <p v-if="!data && busy" class="cms-muted">Checking…</p>

    <template v-if="data">
      <section v-for="l in lists" v-show="l.items.length" :key="l.state" class="cms-card">
        <h2 class="cms-card-title">{{ l.title }} <span class="cms-muted">{{ l.items.length }}</span></h2>
        <ul :class="['checks', l.state]">
          <li v-for="c in l.items" :key="c.name + c.text">
            <component :is="l.icon" :size="18" aria-hidden="true" />
            <div><strong>{{ c.name }}</strong><p>{{ c.text }}</p></div>
            <NuxtLink v-if="c.to && l.state !== 'ok'" :to="c.to" class="btn btn-secondary btn-sm">Open</NuxtLink>
          </li>
        </ul>
      </section>

      <form class="cms-card" @submit.prevent="save">
        <div>
          <h2 class="cms-card-title">Company details</h2>
          <p class="cms-muted">Shown in the footer, on About, Terms, Privacy and Legal, and on invoices.</p>
        </div>
        <div class="cms-form">
          <label v-for="f in fields" :key="f.key" :class="['cms-field', f.wide ? 'w-full' : 'w-half']">
            <span class="cms-label">{{ f.label }}</span>
            <input v-model="company[f.key]" class="form-input" maxlength="300" :type="f.key === 'email' ? 'email' : 'text'" />
            <span v-if="f.hint" class="cms-hint">{{ f.hint }}</span>
          </label>
        </div>
        <div><button type="submit" class="btn btn-primary" :disabled="busy">Save</button></div>
      </form>

      <section class="cms-card">
        <div>
          <h2 class="cms-card-title">Waiting list</h2>
          <p class="cms-muted">
            People who want to hear when they can order from their country. Open a country under
            <NuxtLink to="/system/geo">Geo &amp; Country Rules</NuxtLink>, then write to them here.
            <template v-if="!data.mailOn">Email has to be set up first.</template>
          </p>
        </div>
        <p v-if="!data.waiting.length" class="cms-muted">Nobody yet.</p>
        <div v-else class="cms-table-wrap">
          <table class="cms-table">
            <thead><tr><th>Country</th><th>People</th><th></th></tr></thead>
            <tbody>
              <tr v-for="w in data.waiting" :key="w.country">
                <td>{{ w.name }}</td>
                <td>{{ w.people }}</td>
                <td class="act">
                  <span v-if="w.busy" class="cms-muted">Being sent</span>
                  <span v-else-if="!w.open" class="cms-muted">Not open yet</span>
                  <template v-else-if="telling === w.country">
                    <button type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="tell(w.country)">Yes, email {{ w.people }}</button>
                    <button type="button" class="btn btn-secondary btn-sm" @click="telling = ''">No</button>
                  </template>
                  <button v-else type="button" class="btn btn-secondary btn-sm" :disabled="busy || !data.mailOn" @click="telling = w.country">Tell them it’s open</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="cms-card">
        <h2 class="cms-card-title">Check these yourself</h2>
        <ul class="self">
          <li>A lawyer has read Terms, Privacy and Legal for the countries you sell in.</li>
          <li>Somebody who speaks Arabic as their first language has read the Arabic site.</li>
          <li>You ordered a plan yourself, paid it, installed the eSIM and got the money back.</li>
          <li>The site’s <code>.data</code> folder, with the database and your uploads, is on a disk that stays and is backed up every day.</li>
        </ul>
      </section>
    </template>
  </div>
</template>

<style scoped>
.checks { list-style: none; margin: 0; padding: 0; }
.checks li { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 0.75rem; align-items: start; padding: 0.75rem 0; border-top: 1px solid var(--border); font-size: 0.875rem; }
.checks li:first-child { border-top: 0; padding-top: 0; }
.checks li:last-child { padding-bottom: 0; }
.checks p { margin: 0.15rem 0 0; color: var(--muted-foreground); overflow-wrap: anywhere; }
.checks svg { margin-top: 0.1rem; }
.must svg { color: var(--danger); }
.should svg { color: var(--warning-foreground); }
.ok svg { color: var(--success); }
.cms-muted a { font-weight: 600; text-decoration: underline; }
.act { display: flex; justify-content: flex-end; gap: 0.5rem; }
.self { margin: 0; padding-inline-start: 1.1rem; list-style: disc; display: grid; gap: 0.4rem; font-size: 0.875rem; }
</style>
