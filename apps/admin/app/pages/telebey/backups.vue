<script setup lang="ts">
import { ArchiveRestore, Download, KeyRound, RefreshCw } from 'lucide-vue-next';

useHead({ title: 'Backups' });

interface Place { place: string; ok: boolean; why?: string; gone?: boolean; missing?: number; heldUntil?: string | null }
interface Backup { name: string; startedAt: string; state: 'running' | 'good' | 'partly' | 'bad'; size: number; objects: number; added: number; why: string; places: Place[] }
interface State {
  key: { keys: string[]; from: 'server' | 'admin' } | null;
  signedBy: string;
  running: boolean;
  places: { kind: 'folder' | 'storage'; name: string; there: boolean; sameDisk: boolean }[];
  hours: number;
  keepDays: number;
  lockDays: number;
  localDb: boolean;
  lastGood: string | null;
  late: boolean;
  list: Backup[];
}

const { problem } = useTelebey();
const data = ref<State | null>(null);
const busy = ref(true);
const error = ref('');
const notice = ref('');

const when = (at: string) => new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const size = (n: number) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} KB` : n < 1e9 ? `${(n / 1e6).toFixed(1)} MB` : `${(n / 1e9).toFixed(1)} GB`);
const STATES: Record<Backup['state'], string> = { running: 'Being made', good: 'Works', partly: 'Works in one place', bad: 'Didn’t work' };
const ready = computed(() => !!data.value?.key && data.value.places.length > 0);
const latest = (place: string) => data.value?.list.flatMap((b) => b.places).find((p) => p.place === place && p.ok);
const missing = computed(() => Math.max(0, ...(data.value?.list.find((b) => b.state !== 'running')?.places.map((p) => p.missing ?? 0) ?? [])));

async function run(job?: () => Promise<string>) {
  busy.value = true;
  error.value = '';
  notice.value = '';
  try {
    notice.value = (await job?.()) ?? '';
    data.value = await $fetch<State>('/api/telebey/backups');
  } catch (e) {
    error.value = problem(e);
  } finally {
    busy.value = false;
  }
}
const send = (body: Record<string, string>) => $fetch('/api/telebey/backups', { method: 'POST', body });
const backUp = () => run(async () => { await send({ action: 'run' }); return ''; });

// While one is being made, look every two seconds.
let timer: ReturnType<typeof setTimeout> | undefined;
watch(() => [data.value, data.value?.running], () => {
  clearTimeout(timer);
  if (data.value?.running) timer = setTimeout(() => $fetch<State>('/api/telebey/backups').then((s) => (data.value = s)).catch(() => {}), 2000);
});
onMounted(() => run());
onUnmounted(() => clearTimeout(timer));

// ─── The key ───
const making = ref(false);
const fresh = ref<BackupKey | null>(null);
const kept = ref(false);
const trouble = ref('');
function start() {
  fresh.value = null;
  kept.value = false;
  trouble.value = '';
  making.value = true;
}
async function make() {
  trouble.value = '';
  try {
    fresh.value ??= await makeBackupKey(data.value!.signedBy);
    const url = URL.createObjectURL(new Blob([fresh.value.file], { type: 'text/plain' }));
    Object.assign(document.createElement('a'), { href: url, download: 'telebey-backup-key.txt' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (e) {
    trouble.value = e instanceof Error ? e.message : String(e);
  }
}
async function use() {
  trouble.value = '';
  busy.value = true;
  try {
    data.value = await $fetch<State>('/api/telebey/backups', { method: 'POST', body: { action: 'key', key: fresh.value!.recipient } });
    making.value = false;
    fresh.value = null;
    notice.value = 'Backups are locked with your key from now on.';
  } catch (e) {
    trouble.value = problem(e);
  } finally {
    busy.value = false;
  }
}

const file = ref<HTMLInputElement | null>(null);
async function check(e: Event) {
  const input = e.target as HTMLInputElement;
  const chosen = input.files?.[0];
  input.value = '';
  if (!chosen) return;
  error.value = '';
  notice.value = '';
  try {
    const found = chosen.size < 100_000 ? await recipientsIn(await chosen.text()) : [];
    if (!found.length) error.value = `There is no key in ${chosen.name}.`;
    else if (found.some((r) => data.value!.key!.keys.includes(r))) notice.value = `${chosen.name} is the right key. It opens the backups that are made now.`;
    else error.value = `${chosen.name} is another key. It doesn’t open the backups that are made now.`;
  } catch {
    error.value = 'This browser is too old to check a key. Use the newest Chrome, Edge, Firefox or Safari.';
  }
}
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><ArchiveRestore :size="22" /> Backups</h1>
        <p class="cms-desc">The website copies everything it saves{{ data ? ` every ${data.hours === 1 ? 'hour' : `${data.hours} hours`}` : '' }}. It opens each copy again to see whether it works.</p>
      </div>
      <div class="cms-actions">
        <button type="button" class="btn btn-secondary" :disabled="busy" @click="run()"><RefreshCw :size="15" /> Refresh</button>
        <button type="button" class="btn btn-primary" :disabled="busy || !ready || data?.running" @click="backUp">{{ data?.running ? 'Making one…' : 'Back up now' }}</button>
      </div>
    </div>
    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <p v-if="notice" class="cms-success" role="status">{{ notice }}</p>

    <template v-if="data">
      <p v-if="!data.localDb" class="cms-warning" role="alert">The database is on another server, so that server has to make its own backups.</p>
      <p v-else-if="!ready" class="cms-warning" role="alert">No backups are made yet. {{ data.key ? '' : 'Make a key first. ' }}{{ data.places.length ? '' : 'Set BACKUP_DIR or BACKUP_S3_ENDPOINT on the server, so they have a place.' }}</p>
      <p v-else-if="data.late && !data.running" class="cms-error" role="alert">{{ data.lastGood ? `The last one that worked is from ${when(data.lastGood)}.` : 'None has worked yet.' }}</p>
      <p v-if="missing" class="cms-error" role="alert">{{ missing === 1 ? 'One file of a customer is' : `${missing} files of customers are` }} damaged or gone from the server. The rest is in the backups.</p>

      <section class="cms-card">
        <h2><KeyRound :size="16" aria-hidden="true" /> Your key</h2>
        <template v-if="data.key">
          <p>Backups only open with your key file, so keep it safe. The server doesn’t have it.</p>
          <p v-for="k in data.key.keys" :key="k" class="mono">{{ k }}</p>
          <div class="row">
            <button type="button" class="btn btn-secondary btn-sm" @click="file?.click()">Check my key file</button>
            <button v-if="data.key.from === 'admin'" type="button" class="btn btn-secondary btn-sm" @click="start">Make another key</button>
            <span v-else class="cms-muted">Set on the server with BACKUP_KEY.</span>
            <input ref="file" type="file" accept=".txt,.key,text/plain" class="sr-only" tabindex="-1" aria-label="Key file" @change="check" />
          </div>
        </template>
        <template v-else>
          <p>Backups are locked, so a thief can’t read them. Your browser makes the key and saves it as a file. The server never gets it.</p>
          <button type="button" class="btn btn-primary" @click="start">Make a key</button>
        </template>
      </section>

      <section class="cms-card">
        <h2>Where they go</h2>
        <p v-if="!data.places.length" class="cms-muted">Nowhere yet.</p>
        <ul class="rows">
          <li v-for="p in data.places" :key="p.name">
            <strong class="mono">{{ p.name }}</strong>
            <span v-if="!p.there" class="cms-badge danger">Not there</span>
            <span v-else-if="p.sameDisk" class="cms-badge danger">Same disk as the website</span>
            <span class="cms-muted">
              <template v-if="p.sameDisk">When that disk breaks, both are gone. Choose another machine or provider.</template>
              <template v-else-if="latest(p.name)?.heldUntil">Nobody can remove the newest one before {{ when(latest(p.name)!.heldUntil!) }}, not even with the keys of the server.</template>
              <template v-else>Whoever breaks into the server can also remove these.</template>
            </span>
          </li>
        </ul>
        <p class="cms-muted">Everything from the last two days stays, and one a day for {{ data.keepDays }} days.</p>
      </section>

      <section class="cms-card">
        <h2>Made so far</h2>
        <p v-if="!data.list.length" class="cms-muted">None yet.</p>
        <div v-else class="cms-table-wrap">
          <table class="cms-table">
            <thead><tr><th>When</th><th>Does it work?</th><th>Size</th><th>Files next to it</th></tr></thead>
            <tbody>
              <tr v-for="b in data.list" :key="b.name">
                <td>{{ when(b.startedAt) }}</td>
                <td>
                  <span class="cms-badge" :class="{ danger: b.state === 'bad' || b.state === 'partly' }">{{ STATES[b.state] }}</span>
                  <span v-if="b.why" class="why">{{ b.why }}</span>
                  <span v-for="p in b.places.filter((x) => x.gone)" :key="p.place" class="why">Somebody removed it from {{ p.place }}.</span>
                </td>
                <td>{{ b.size ? size(b.size) : '' }}</td>
                <td>{{ b.size ? `${b.objects}${b.added ? `, ${b.added} new` : ''}` : '' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
      <p class="cms-muted">Putting one back happens on the server with one command. It is in docs/go-live.md, under Backups.</p>
    </template>
    <p v-else-if="busy" class="cms-muted">Loading…</p>

    <AppModal :open="making" title="Make a key" :busy="busy" @close="making = false">
      <div class="make">
        <p>You get a file. Without it nobody can open a backup, not even you or us. Keep it in two places, such as a password manager and a USB stick, and not on the server.</p>
        <p v-if="data?.key" class="cms-warning">Backups from before still need the key you have now, so keep that one too.</p>
        <p v-if="trouble" class="cms-error" role="alert">{{ trouble }}</p>
        <button type="button" class="btn" :class="fresh ? 'btn-secondary' : 'btn-primary'" @click="make"><Download :size="15" aria-hidden="true" /> {{ fresh ? 'Save the file again' : 'Make the key and save the file' }}</button>
        <template v-if="fresh">
          <label class="kept"><input v-model="kept" type="checkbox" /> I keep the file in two places</label>
          <button type="button" class="btn btn-primary" :disabled="!kept || busy" @click="use">Use this key</button>
        </template>
      </div>
    </AppModal>
  </div>
</template>

<style scoped>
h2 { display: flex; align-items: center; gap: 0.4rem; font-size: 1rem; font-weight: 600; margin-bottom: 0.5rem; }
.cms-card p { margin-bottom: 0.6rem; font-size: 0.9rem; }
.row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
.rows { list-style: none; margin: 0 0 0.5rem; padding: 0; }
.rows li { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.25rem 0.6rem; padding: 0.6rem 0; border-top: 1px solid var(--border); font-size: 0.875rem; }
.mono { font-family: var(--font-mono); font-size: 0.8rem; overflow-wrap: anywhere; }
.why { display: block; margin-top: 0.25rem; font-size: 0.8rem; color: var(--muted-foreground); overflow-wrap: anywhere; }
.make { display: flex; flex-direction: column; align-items: flex-start; gap: 0.75rem; font-size: 0.9rem; }
.kept { display: flex; align-items: center; gap: 0.5rem; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
