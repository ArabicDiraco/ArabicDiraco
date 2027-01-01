<script setup lang="ts">
import { CircleCheck, CircleX, Download, RefreshCw, ShieldAlert } from 'lucide-vue-next';

useHead({ title: 'Security' });

interface Incident {
  id: number; rule: string; subject: string; level: SecurityLevel; title: string; state: 'open' | 'looking' | 'closed'; openedAt: string; lastAt: string; events: number;
  lookedBy: string; closedAt: string | null; closedBy: string; outcome: '' | 'over' | 'false'; quietUntil: string | null;
}
interface Line { at: string; kind: 'event' | 'did' | 'note' | 'state' | 'proof'; who: string; text: string; event: SecurityEvent | null }
interface Details extends Incident { todo: string[]; lines: Line[]; addresses: string[]; members: string[]; administrators: string[]; names: Record<string, string> }
interface State {
  incidents: Incident[];
  log: { lines: number; since: string | null; broken: { n: number; at: string }[]; endGone: boolean; checkedAt: string };
  alarms: { places: { mail: string[]; mailWorks: boolean; slack: string; hook: string; from: SecurityLevel }; last: { at: string; title: string; place: string; ok: boolean; why: string; incident: number | null }[] };
  refused: { hour: string; n: number }[];
  happened: { kind: string; text: string; level: SecurityLevel; n: number }[];
  firewall: { sureOfAddresses: boolean | null; shutOut: number };
  backup: { lastGood: string | null; late: boolean; key: boolean; places: number; localDb: boolean };
  keys: { many: number; beside: boolean };
  disk: { free: number; size: number; low: boolean };
  version: string;
  signsWith: string;
}

const ADDRESS = '/api/telebey/security';
const { problem } = useTelebey();
const { loadCounts } = useAdminUi();
const route = useRoute();
const router = useRouter();
const { data, busy, error, notice, run } = useOverview<State>(ADDRESS);

const waiting = computed(() => (data.value?.incidents ?? []).filter((i) => i.state !== 'closed'));
const closed = computed(() => (data.value?.incidents ?? []).filter((i) => i.state === 'closed'));
const count = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
const gigabytes = (n: number) => `${(n / 1e9).toLocaleString(undefined, { maximumFractionDigits: n < 1e10 ? 1 : 0 })} GB`;

// ─── Whether every part is on ───
interface Part { name: string; ok: boolean; text: string; to?: string; button?: string; act?: () => void }
const parts = computed<Part[]>(() => {
  const d = data.value;
  if (!d) return [];
  const { places, last } = d.alarms;
  const where = [...(places.mailWorks ? places.mail : []), places.slack, places.hook].filter(Boolean);
  const latest = where.map((place) => last.find((a) => a.place === place)).filter((a) => a !== undefined);
  const lost = latest.find((a) => !a.ok);
  const wrong = d.log.broken.length + Number(d.log.endGone);
  const changed = waiting.value.some((i) => i.rule === 'changed');
  const b = d.backup;
  return [
    {
      name: 'Alarms',
      ok: where.length > 0 && !lost,
      text: !where.length
        ? places.mail.length ? 'They go nowhere, because the site can’t send email yet. Set SMTP_URL and MAIL_FROM on the server.' : 'They go nowhere, so nobody hears it when something is wrong. Set SECURITY_EMAIL on the server to your email address.'
        : lost ? `The last one didn’t arrive at ${lost.place}: ${lost.why}` : `They go to ${where.join(', ')}. ${latest.length ? `The last one arrived ${moment(latest[0]!.at)}.` : 'None was sent yet, so try it.'}`,
      button: 'Send a test', act: () => run({ action: 'test' }, 'Sent. Look below whether it arrived, and look in your inbox.'),
    },
    {
      name: 'Security log', ok: !wrong, to: '/telebey/security-log',
      text: wrong ? 'Lines were changed, removed or slipped in.' : `${count(d.log.lines, 'line', 'lines')}, and all are as they were written. Checked ${moment(d.log.checkedAt)}.`,
      button: 'Check it now', act: () => run({ action: 'check-log' }, 'Every line was checked.'),
    },
    {
      name: 'Backups', to: '/telebey/backups', ok: !b.localDb || (b.key && b.places > 0 && !b.late),
      text: !b.localDb ? 'The database is on another server, so that server has to make them.'
        : !b.key || !b.places ? 'None are made yet.'
        : b.lastGood ? `The last one that worked is from ${moment(b.lastGood)}.` : 'None has worked yet.',
    },
    {
      name: 'Firewall', to: '/telebey/firewall', ok: d.firewall.sureOfAddresses !== false,
      text: d.firewall.sureOfAddresses === false ? 'On, but it can’t shut anybody out, because visitors can lie about their address. Set ADDRESS_HEADER on the server.' : `On. ${d.firewall.shutOut ? `${count(d.firewall.shutOut, 'address is', 'addresses are')} shut out now.` : 'Nobody is shut out now.'}`,
    },
    {
      name: 'Files of the site', ok: !changed,
      text: changed ? 'Somebody changed them while the site was running.' : d.version ? `Nobody changed one since the site started. This is version ${d.version}.` : 'Not checked yet.',
    },
    { name: 'Disk', ok: !d.disk.low, text: `${gigabytes(d.disk.free)} of ${gigabytes(d.disk.size)} is free.` },
    {
      name: 'Key of the data', ok: !d.keys.beside,
      text: d.keys.beside ? 'It’s on the same disk as the data, so whoever steals that disk can read everything. Set DATA_KEY on the server.' : 'The data is locked, and the key isn’t beside it.',
      button: 'Make a new key', act: () => (asking.value = { title: 'Make a new key?', text: 'Everything is locked with the new one from now on, and what is there already follows by itself. A new backup is made right away. Do this when somebody may have seen the old one.', button: 'Make a new key', go: newKey }),
    },
  ];
});
async function newKey() {
  try {
    await $fetch('/api/telebey/vault', { method: 'POST', body: {} });
    await run(undefined, '');
    notice.value = 'There is a new key. The rest is locked with it in the background.';
  } catch (e) {
    error.value = problem(e);
  }
}

// ─── The last day ───
const hours = computed(() => {
  const found = new Map((data.value?.refused ?? []).map((r) => [Date.parse(r.hour), r.n]));
  const now = new Date().setMinutes(0, 0, 0);
  return Array.from({ length: 24 }, (_, i) => {
    const at = now - (23 - i) * 3_600_000;
    const clock = new Date(at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    return { name: moment(new Date(at).toISOString()).replace(/^./, (c) => c.toUpperCase()), short: i % 6 === 2 ? clock : '', value: found.get(at) ?? 0 };
  });
});

// ─── One incident ───
const details = ref<Details | null>(null);
const working = ref(false);
const trouble = ref('');
const words = ref('');
const shutFor = ref(24);
const named = (text: string) => withNames(text, details.value?.names ?? {});
const doings = computed(() => details.value?.lines.filter((l) => l.kind === 'did' || l.kind === 'note' || l.kind === 'state') ?? []);
const happened = computed(() => details.value?.lines.filter((l) => l.event) ?? []);
const proof = computed(() => details.value?.lines.filter((l) => l.kind === 'proof') ?? []);

async function show(id: number) {
  error.value = '';
  try {
    details.value = await $fetch<Details>(`${ADDRESS}/incidents/${id}`);
    trouble.value = words.value = '';
    await router.replace({ query: { incident: String(id) } });
  } catch (e) {
    error.value = problem(e);
  }
}
function leave() {
  details.value = null;
  void router.replace({ query: {} });
}
async function doIt(body: Record<string, unknown>) {
  if (!details.value) return;
  working.value = true;
  trouble.value = '';
  try {
    details.value = await $fetch<Details>(`${ADDRESS}/incidents/${details.value.id}`, { method: 'POST', body });
    if (body.text) words.value = '';
    await refresh();
    void loadCounts();
  } catch (e) {
    trouble.value = problem(e);
  } finally {
    working.value = false;
  }
}
const HOURS: Record<number, string> = { 1: 'an hour', 24: 'a day', 720: '30 days', 0: 'good' };
interface Asking { title: string; text: string; button: string; danger?: boolean; go: () => unknown }
const asking = ref<Asking | null>(null);
const sure = () => {
  const { go } = asking.value!;
  asking.value = null;
  void go();
};
const shutOut = (address: string) => (asking.value = {
  title: `Shut out ${address} for ${HOURS[shutFor.value]}?`, text: 'Nobody behind it sees the website any more. Customers who are signed in still get through, and others can still sign in.', button: 'Shut out', danger: true,
  go: () => doIt({ action: 'shut-out', value: address, hours: shutFor.value }),
});
const endMember = (who: string) => (asking.value = {
  title: `Sign out ${named(who)}?`, text: 'On every device, and their key for programs stops too. They can sign in again right away, and get a message about it.', button: 'Sign out', danger: true,
  go: () => doIt({ action: 'end-member', value: who }),
});
const endAdmin = (who: string) => (asking.value = {
  title: `Sign out ${who}?`, text: 'Everywhere in Admin. They have to give their password and their second step again.', button: 'Sign out', danger: true, go: () => doIt({ action: 'end-admin', value: who }),
});
const nothing = () => (asking.value = {
  title: 'Was nothing wrong?', text: details.value?.subject ? `Then you don’t hear about the same thing with ${named(details.value.subject)} for 30 days. It still goes in the log.` : 'Then it’s closed. When it happens again, you hear it again.', button: 'Nothing was wrong',
  go: () => doIt({ action: 'close', outcome: 'false', text: words.value }),
});

// The address in an alarm opens the incident it is about.
const wanted = Number(route.query.incident);
if (wanted) onMounted(() => show(wanted));
watch(() => route.query.incident, (id) => {
  if (!id) details.value = null;
  else if (Number(id) !== details.value?.id) void show(Number(id));
});

/** Without a spinner, and what was there stays when it doesn't work. */
const old = ref(false);
async function refresh() {
  try {
    data.value = await $fetch<State>(ADDRESS);
    old.value = false;
  } catch {
    old.value = true;
  }
}
useWhileHere(async () => {
  if (busy.value || working.value) return;
  await refresh();
  const id = details.value?.id;
  const now = id ? await $fetch<Details>(`${ADDRESS}/incidents/${id}`).catch(() => null) : null;
  if (now && details.value?.id === id && !working.value) details.value = now;
});
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><ShieldAlert :size="22" /> Security</h1>
        <p class="cms-desc">The website watches itself day and night, and stops what it can. When it needs a person, it says so here and sends an alarm. This page keeps itself up to date.</p>
      </div>
      <button type="button" class="btn btn-secondary" :disabled="busy" @click="run()"><RefreshCw :size="15" /> Refresh</button>
    </div>
    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>
    <p v-if="old" class="cms-warning" role="alert">The website doesn’t answer, so what you see here is old.</p>
    <p v-if="busy && !data" class="cms-muted">Loading…</p>

    <template v-if="data">
      <section class="cms-card" aria-live="polite">
        <h2>For you to look at</h2>
        <p v-if="!waiting.length" class="calm"><CircleCheck :size="20" aria-hidden="true" /> Nothing needs you now.</p>
        <ul v-else class="rows needs">
          <li v-for="i in waiting" :key="i.id">
            <span class="cms-badge" :class="SECURITY_LEVELS[i.level].badge"><component :is="SECURITY_LEVELS[i.level].icon" :size="13" aria-hidden="true" /> {{ SECURITY_LEVELS[i.level].label }}</span>
            <div class="grow">
              <strong>{{ i.title }}</strong>
              <p class="cms-muted">Since {{ moment(i.openedAt) }}, {{ count(i.events, 'event', 'events') }}. {{ i.state === 'looking' ? `${i.lookedBy} is looking into it.` : 'Nobody looked at it yet.' }}</p>
            </div>
            <button type="button" class="btn btn-sm" :class="i.state === 'open' ? 'btn-primary' : 'btn-secondary'" :aria-label="`Look at: ${i.title}`" @click="show(i.id)">Look at it</button>
          </li>
        </ul>
      </section>

      <section class="cms-card">
        <h2>Is everything on?</h2>
        <ul class="rows parts">
          <li v-for="p in parts" :key="p.name">
            <component :is="p.ok ? CircleCheck : CircleX" :size="18" :class="p.ok ? 'good' : 'bad'" :aria-label="p.ok ? 'Good' : 'Not good'" role="img" />
            <div class="grow"><strong><NuxtLink v-if="p.to" :to="p.to">{{ p.name }}</NuxtLink><template v-else>{{ p.name }}</template></strong><p class="cms-muted">{{ p.text }}</p></div>
            <button v-if="p.button" type="button" class="btn btn-secondary btn-sm" :disabled="busy" @click="p.act?.()">{{ p.button }}</button>
          </li>
        </ul>
      </section>

      <div class="two">
        <TelebeyTimeBars title="Refused by the firewall" span="Last 24 hours" :items="hours" :format="(n) => Math.round(n).toLocaleString()" />
        <section class="cms-card">
          <h2>What happened in the last 24 hours</h2>
          <p v-if="!data.happened.length" class="cms-muted">Nothing yet.</p>
          <ul v-else class="rows small">
            <li v-for="h in data.happened" :key="h.kind">
              <component :is="SECURITY_LEVELS[h.level].icon" :size="15" :class="SECURITY_LEVELS[h.level].badge === 'danger' ? 'bad' : 'dim'" :aria-label="SECURITY_LEVELS[h.level].label" role="img" />
              <NuxtLink class="grow" :to="{ path: '/telebey/security-log', query: { kind: h.kind } }">{{ h.text }}</NuxtLink>
              <span class="number">{{ h.n.toLocaleString() }}</span>
            </li>
          </ul>
        </section>
      </div>

      <section class="cms-card">
        <h2>Alarms that were sent</h2>
        <p v-if="!data.alarms.last.length" class="cms-muted">None yet.</p>
        <div v-else class="wrap">
          <table class="cms-table cms-cards">
            <thead><tr><th>Alarm</th><th>When</th><th>Where to</th><th>Arrived</th></tr></thead>
            <tbody>
              <tr v-for="(a, i) in data.alarms.last.slice(0, 12)" :key="i">
                <td><button v-if="a.incident" type="button" class="as-link" @click="show(a.incident)">{{ a.title }}</button><template v-else>{{ a.title }}</template></td>
                <td data-label="When">{{ moment(a.at) }}</td>
                <td data-label="Where to">{{ a.place || 'Nowhere' }}</td>
                <td data-label="Arrived"><span><span class="cms-badge" :class="a.ok ? 'published' : 'danger'">{{ a.ok ? 'Yes' : 'No' }}</span> <span v-if="a.why" class="cms-muted">{{ a.why }}</span></span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <details v-if="closed.length" class="cms-card">
        <summary>Closed ({{ closed.length }})</summary>
        <ul class="rows small">
          <li v-for="i in closed" :key="i.id">
            <button type="button" class="as-link grow" @click="show(i.id)">{{ i.title }}</button>
            <span class="cms-muted">{{ i.outcome === 'false' ? 'Nothing was wrong' : 'Solved' }}, {{ i.closedBy }}, {{ moment(i.closedAt!) }}</span>
          </li>
        </ul>
      </details>
    </template>

    <AppModal :open="!!details" size="lg" :title="details?.title ?? ''" :busy="working" @close="leave">
      <template v-if="details">
        <p class="facts">
          <span class="cms-badge" :class="SECURITY_LEVELS[details.level].badge"><component :is="SECURITY_LEVELS[details.level].icon" :size="13" aria-hidden="true" /> {{ SECURITY_LEVELS[details.level].label }}</span>
          <span class="cms-muted">Since {{ moment(details.openedAt) }}, {{ count(details.events, 'event', 'events') }}, the last one {{ moment(details.lastAt) }}. {{ details.state === 'closed' ? `Closed by ${details.closedBy}.` : details.state === 'looking' ? `${details.lookedBy} is looking into it.` : 'Nobody looked at it yet.' }}</span>
          <button v-if="details.state === 'open'" type="button" class="btn btn-primary btn-sm" :disabled="working" @click="doIt({ action: 'look' })">I’m looking into it</button>
          <button v-else-if="details.state === 'closed'" type="button" class="btn btn-secondary btn-sm" :disabled="working" @click="doIt({ action: 'open' })">Open it again</button>
        </p>

        <template v-if="details.todo.length && details.state !== 'closed'">
          <h3>What you do now</h3>
          <ol class="steps"><li v-for="t in details.todo" :key="t">{{ t }}</li></ol>
        </template>

        <template v-if="details.addresses.length || details.members.length || details.administrators.length">
          <h3>What you can do from here</h3>
          <ul class="rows small">
            <li v-for="a in details.addresses" :key="a">
              <span class="grow"><NuxtLink class="mono" :to="{ path: '/telebey/security-log', query: { address: a } }">{{ a }}</NuxtLink> <a class="whose" :href="`https://www.abuseipdb.com/check/${encodeURIComponent(a)}`" target="_blank" rel="noopener noreferrer">Whose is it?</a></span>
              <select v-model.number="shutFor" class="form-input for" :aria-label="`How long to shut out ${a}`"><option v-for="h in [1, 24, 720, 0]" :key="h" :value="h">for {{ HOURS[h] }}</option></select>
              <button type="button" class="btn btn-secondary btn-sm" :disabled="working" @click="shutOut(a)">Shut out</button>
            </li>
            <li v-for="m in details.members" :key="m">
              <NuxtLink class="grow" :to="{ path: '/telebey/security-log', query: { who: m } }">{{ named(m) }}</NuxtLink>
              <button type="button" class="btn btn-secondary btn-sm" :disabled="working" @click="endMember(m)">Sign out everywhere</button>
            </li>
            <li v-for="a in details.administrators" :key="a">
              <NuxtLink class="grow" :to="{ path: '/telebey/security-log', query: { who: a } }">{{ a }}, administrator</NuxtLink>
              <button type="button" class="btn btn-secondary btn-sm" :disabled="working" @click="endAdmin(a)">Sign out of Admin</button>
            </li>
          </ul>
        </template>

        <template v-if="doings.length">
          <h3>What was done</h3>
          <ul class="rows small"><li v-for="(l, i) in doings" :key="i"><span class="time">{{ moment(l.at) }}</span><span class="grow">{{ named(l.text) }}</span><span class="cms-muted">{{ l.who }}</span></li></ul>
        </template>

        <h3>What happened</h3>
        <ul class="rows small">
          <li v-for="l in happened" :key="l.event!.n">
            <span class="time">{{ moment(l.at) }}</span>
            <span class="grow">{{ l.text }}<span class="cms-muted about">{{ aboutEvent(l.event!, details.names) }}</span></span>
            <span class="cms-muted from">{{ [named(l.event!.who), l.event!.address, l.event!.country].filter(Boolean).join(', ') }}</span>
          </li>
        </ul>
        <p v-if="details.events > happened.length" class="cms-muted">And {{ details.events - happened.length }} more like these.</p>

        <details v-for="(p, i) in proof" :key="i" class="proof"><summary>{{ named(p.text.split('\n')[0]!.replace(/:$/, '')) }}</summary><pre>{{ p.text.split('\n').slice(1).join('\n') }}</pre></details>

        <form class="note" @submit.prevent="doIt({ action: 'note', text: words })">
          <label class="cms-field"><span class="cms-label">Write something down</span><textarea v-model="words" rows="2" maxlength="2000" class="form-input" placeholder="What you found, or what you did about it" /></label>
          <div class="cms-actions">
            <button type="submit" class="btn btn-secondary btn-sm" :disabled="working || !words.trim()">Save the note</button>
            <a class="btn btn-secondary btn-sm" :href="`${ADDRESS}/incidents/${details.id}?file`" download><Download :size="14" aria-hidden="true" /> Save all of it as a file</a>
          </div>
          <p class="cms-hint">The file is for the police, your insurance or a lawyer. It’s signed, so scripts/check-evidence.mjs can show later that nobody changed it. This server signs with <span class="mono">{{ data?.signsWith }}</span></p>
        </form>
      </template>
      <template #footer>
        <span v-if="trouble" class="cms-field-error" role="alert">{{ trouble }}</span>
        <template v-if="details && details.state !== 'closed'">
          <button type="button" class="btn btn-secondary" :disabled="working" @click="nothing">Nothing was wrong</button>
          <button type="button" class="btn btn-primary" :disabled="working" @click="doIt({ action: 'close', outcome: 'over', text: words })">It’s solved</button>
        </template>
        <button v-else type="button" class="btn btn-secondary" @click="leave">Close</button>
      </template>
    </AppModal>
    <ConfirmDialog :is-open="!!asking" :danger="asking?.danger" :title="asking?.title ?? ''" :message="asking?.text ?? ''" :confirm-label="asking?.button" @confirm="sure" @cancel="asking = null" />
  </div>
</template>

<style scoped>
h2, summary { font-size: 1rem; font-weight: 600; margin: 0; }
h3 { font-size: 0.875rem; font-weight: 600; margin: 1.25rem 0 0.25rem; }
.cms-card { gap: 0.5rem; }
.calm { display: flex; align-items: center; gap: 0.5rem; margin: 0.25rem 0; }
.calm svg, .good { color: var(--success); }
.bad { color: var(--danger); }
.dim { color: var(--muted-foreground); }
.rows { list-style: none; margin: 0; padding: 0; }
.rows li { display: flex; align-items: center; gap: 0.75rem; padding: 0.75rem 0; border-top: 1px solid var(--border); font-size: 0.875rem; }
.rows li:first-child { border-top: 0; }
.rows li > svg, .rows .btn, .rows .cms-badge { flex: none; }
.rows p { margin: 0.15rem 0 0; }
.small li { padding: 0.5rem 0; }
.grow { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.rows a { color: inherit; text-decoration: none; }
.rows a:hover, .as-link:hover { text-decoration: underline; }
.rows strong a { text-decoration: underline; text-underline-offset: 3px; text-decoration-color: var(--ring); }
.number { font-variant-numeric: tabular-nums; font-weight: 600; }
.two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr)); gap: 1.25rem; align-items: start; }
.wrap { overflow-x: auto; }
.cms-table td { white-space: normal; overflow-wrap: anywhere; }
.as-link { text-align: left; color: inherit; font: inherit; font-weight: 500; }
summary { cursor: pointer; }
.facts { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.75rem; margin: 0; }
.steps { margin: 0; padding-left: 1.25rem; display: grid; gap: 0.35rem; font-size: 0.9rem; }
.for { width: auto; height: 2rem; padding-block: 0; font-size: 0.8125rem; }
.time { flex: none; width: 9.5rem; color: var(--muted-foreground); font-variant-numeric: tabular-nums; }
.about { display: block; }
.from { max-width: 13rem; text-align: right; overflow-wrap: anywhere; }
.proof { margin-top: 0.75rem; }
.proof summary { font-size: 0.875rem; }
pre { margin: 0.5rem 0 0; padding: 0.75rem; border-radius: var(--radius-md); background: var(--muted); font-family: var(--font-mono); font-size: 0.75rem; overflow-x: auto; }
.mono { font-family: var(--font-mono); font-size: 0.8125rem; overflow-wrap: anywhere; }
.rows .whose { margin-left: 0.35rem; color: var(--muted-foreground); font-size: 0.8125rem; text-decoration: underline; text-underline-offset: 3px; }
.note { margin-top: 1.25rem; display: grid; gap: 0.6rem; }
@media (max-width: 640px) {
  .rows li { flex-wrap: wrap; }
  .needs li > .grow { flex-basis: 100%; }
  .parts li { row-gap: 0.5rem; }
  .parts li > .grow { flex-basis: calc(100% - 18px - 0.75rem); }
  .parts li > .btn { margin-left: calc(18px + 0.75rem); }
  .time { width: 100%; }
  .from { max-width: none; width: 100%; text-align: left; }
}
</style>
