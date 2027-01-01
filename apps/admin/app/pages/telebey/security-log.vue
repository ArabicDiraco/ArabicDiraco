<script setup lang="ts">
import { Download, ListTree, RefreshCw } from 'lucide-vue-next';

useHead({ title: 'Security Log' });

interface Page { events: SecurityEvent[]; more: boolean; names: Record<string, string> }

const ADDRESS = '/api/telebey/security/events';
const KINDS: [string, string][] = [
  ['', 'Everything'], ['admin.', 'Admin'], ['member.', 'Customers'], ['firewall.', 'Firewall'], ['webhook.', 'Reports from Stripe, Slack and suppliers'], ['cloud.', 'Cloud files'],
  ['data.', 'Locked data'], ['backup.', 'Backups'], ['site.', 'The site itself'], ['log.', 'This log'], ['alarm.', 'Alarms'], ['incident.', 'Incidents'],
];
const { problem } = useTelebey();
const route = useRoute();
const router = useRouter();
const asked = (name: string) => String(route.query[name] ?? '');
const filter = reactive({ kind: asked('kind'), level: asked('level'), who: asked('who'), address: asked('address') });
/** One kind comes from the page Security, and isn't in the list. */
const kinds = computed(() => (KINDS.some(([k]) => k === filter.kind) ? KINDS : [...KINDS, [filter.kind, `Only ${filter.kind}`] as [string, string]]));

const items = ref<SecurityEvent[]>([]);
const names = ref<Record<string, string>>({});
const more = ref(false);
const busy = ref(true);
const error = ref('');
const query = computed(() => Object.fromEntries(Object.entries(filter).filter(([, v]) => v.trim()).map(([k, v]) => [k, v.trim()])));
const file = computed(() => `${ADDRESS}?${new URLSearchParams({ ...query.value, file: '1' })}`);

let turn = 0;
async function load(older = false) {
  const mine = ++turn;
  busy.value = true;
  error.value = '';
  try {
    const page = await $fetch<Page>(ADDRESS, { query: { ...query.value, ...(older && { before: items.value.at(-1)?.n }) } });
    // Somebody chose something else in the meantime.
    if (mine !== turn) return;
    items.value = older ? [...items.value, ...page.events] : page.events;
    names.value = { ...names.value, ...page.names };
    more.value = page.more;
  } catch (e) {
    if (mine === turn) error.value = problem(e);
  } finally {
    if (mine === turn) busy.value = false;
  }
}
function search() {
  void router.replace({ query: query.value });
  void load();
}
function only(what: Partial<typeof filter>) {
  Object.assign(filter, { kind: '', level: '', who: '', address: '' }, what);
  search();
}
onMounted(() => load());
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><ListTree :size="22" /> Security log</h1>
        <p class="cms-desc">Who came in, what was refused, what was changed in Admin, and what the server did by itself. Every line has a seal, so it shows when somebody changes one. Lines stay for half a year.</p>
      </div>
      <div class="cms-actions">
        <a class="btn btn-secondary" :href="file" download><Download :size="15" /> Save as a file</a>
        <button type="button" class="btn btn-secondary" :disabled="busy" @click="load()"><RefreshCw :size="15" /> Refresh</button>
      </div>
    </div>
    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>

    <form class="filters" @submit.prevent="search">
      <label class="cms-field"><span class="cms-label">About</span><select v-model="filter.kind" class="form-input" @change="search"><option v-for="[k, name] in kinds" :key="k" :value="k">{{ name }}</option></select></label>
      <label class="cms-field"><span class="cms-label">How bad</span>
        <select v-model="filter.level" class="form-input" @change="search"><option value="">All of it</option><option value="medium">From “Look at it”</option><option value="high">From “Serious”</option><option value="critical">Only “Act now”</option></select>
      </label>
      <label class="cms-field"><span class="cms-label">Who</span><input v-model="filter.who" class="form-input" maxlength="200" autocomplete="off" placeholder="boss" /></label>
      <label class="cms-field"><span class="cms-label">Internet address</span><input v-model="filter.address" class="form-input" maxlength="45" autocomplete="off" placeholder="203.0.113.7" /></label>
      <div class="cms-actions go"><button type="submit" class="btn btn-primary" :disabled="busy">Search</button><button v-if="Object.keys(query).length" type="button" class="btn btn-secondary" @click="only({})">Show everything</button></div>
    </form>

    <p v-if="!items.length" class="cms-muted">{{ busy ? 'Loading…' : 'Nothing found.' }}</p>
    <template v-else>
      <div class="cms-card">
        <table class="cms-table cms-cards">
          <thead><tr><th>What</th><th>When</th><th>Who</th><th>From</th></tr></thead>
          <tbody>
            <tr v-for="e in items" :key="e.n">
              <td>
                <span v-if="SECURITY_LEVELS[e.level].badge !== 'archived'" class="cms-badge" :class="SECURITY_LEVELS[e.level].badge"><component :is="SECURITY_LEVELS[e.level].icon" :size="13" aria-hidden="true" /> {{ SECURITY_LEVELS[e.level].label }}</span>
                {{ e.text }}<span class="cms-muted about">{{ aboutEvent(e, names) }}</span>
              </td>
              <td data-label="When" class="time">{{ moment(e.at) }}</td>
              <td data-label="Who"><button v-if="e.who" type="button" class="as-link" :aria-label="`Only ${names[e.who] ?? e.who}`" @click="only({ who: e.who })">{{ names[e.who] ?? e.who }}</button><span v-else class="cms-muted">The server</span></td>
              <td data-label="From" :class="{ none: !e.address && !e.country }"><span><button v-if="e.address" type="button" class="as-link mono" :aria-label="`Only ${e.address}`" @click="only({ address: e.address })">{{ e.address }}</button> <span class="cms-muted">{{ e.country }}</span></span></td>
            </tr>
          </tbody>
        </table>
      </div>
      <button v-if="more" type="button" class="btn btn-secondary older" :disabled="busy" @click="load(true)">{{ busy ? 'Loading…' : 'Older' }}</button>
    </template>
  </div>
</template>

<style scoped>
.filters { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr)); gap: 0.75rem; align-items: end; }
.go { align-self: end; }
.cms-card { padding-block: 0.5rem; }
.cms-table td { white-space: normal; overflow-wrap: anywhere; vertical-align: top; }
.about { display: block; }
.time { font-variant-numeric: tabular-nums; }
.as-link { text-align: left; color: inherit; font: inherit; overflow-wrap: anywhere; }
.as-link:hover { text-decoration: underline; }
.mono { font-family: var(--font-mono); font-size: 0.8125rem; }
.older { align-self: center; }
@media (min-width: 641px) {
  .time { white-space: nowrap; }
}
@media (max-width: 640px) {
  .cms-table .none { display: none; }
}
</style>
