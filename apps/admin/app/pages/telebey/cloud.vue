<script setup lang="ts">
import { Cloud, ExternalLink, RefreshCw, Save, Trash2 } from 'lucide-vue-next';

useHead({ title: 'Telebey Cloud' });

type Door = 'links' | 'requests' | 'phone' | 'mail' | 'api';
const DOORS: { id: Door; label: string; hint: string }[] = [
  { id: 'links', label: 'Links', hint: 'Customers share a file with a link that opens without signing in.' },
  { id: 'requests', label: 'Asking for files', hint: 'Customers make a page where others send them files.' },
  { id: 'phone', label: 'Sending from a phone', hint: 'A code on the computer lets a phone send photos.' },
  { id: 'mail', label: 'Emailing a link', hint: 'Customers let Telebey send a link by email.' },
  { id: 'api', label: 'Keys for programs', hint: 'Customers make a key, so a program can read and send their files.' },
];

interface AdminCloudData {
  settings: {
    quotaBytes: number;
    maxFileBytes: number;
    allowedExtensions: string[];
    blockedExtensions: string[];
    doors: Record<Door, boolean>;
  };
  stats: {
    totalFiles: number;
    totalBytes: number;
    totalDownloads: number;
    totalFolders: number;
    activeUsers: number;
    totalShares: number;
    totalApiKeys: number;
    breakdown: Record<string, { count: number; bytes: number }>;
  };
  files: {
    hash: string;
    name: string;
    fileType: string;
    sizeBytes: number;
    ownerName: string;
    ownerEmail: string;
    downloads: number;
    isShared: boolean;
    trashed: boolean;
    updatedAt: string;
  }[];
  folders: {
    hash: string;
    name: string;
    ownerName: string;
    ownerEmail: string;
    isShared: boolean;
    trashed: boolean;
    updatedAt: string;
  }[];
  users: {
    userId: string;
    email: string;
    name: string;
    fileCount: number;
    usedBytes: number;
    percent: number;
    lastActive: string;
    banned: boolean;
    banReason: string;
  }[];
  apiKeys: {
    id: string;
    userId: string;
    userEmail: string;
    userName: string;
    keyPrefix: string;
    blocked: boolean;
    requests: number;
    lastUsedAt: string | null;
    createdAt: string;
  }[];
  extras?: {
    storage: { driver: 'local' | 's3'; location: string };
    activeFileRequests: number;
    activeWirelessSessions: number;
    storedVersions: number;
    openUploads: number;
    recentActivity: {
      id: string;
      actorName: string;
      action: string;
      itemType: string;
      itemName: string;
      details: string;
      createdAt: string;
    }[];
  };
}

/** What happened, in the words the customer reads too. */
const DID: Record<string, string> = {
  'file.uploaded': 'Added', 'wireless.uploaded': 'Sent from a phone', 'request.submitted': 'Sent by somebody else', 'file.copied': 'Copied', 'file.version': 'New version',
  'file.version.restore': 'Older version put back', 'file.comment': 'Comment', 'folder.created': 'New folder', 'item.deleted': 'Deleted', 'share.link': 'Link turned on',
  'share.person': 'Shared', 'share.mailed': 'Link emailed', 'request.created': 'Asked for files', 'key.created': 'Key for programs made',
};

const { site, problem } = useTelebey();
const busy = ref(true);
const error = ref('');
const notice = ref('');
const q = ref('');
const tab = ref<'overview' | 'files' | 'folders' | 'users' | 'keys' | 'settings'>('overview');
const data = ref<AdminCloudData | null>(null);
const form = ref({ quotaGb: 5, maxFileMb: 100, allowed: '', blocked: '', doors: { links: true, requests: true, phone: true, mail: true, api: false } as Record<Door, boolean> });

const MB = 1024 * 1024;
const GB = 1024 * MB;
const tabs = computed(() => [
  { id: 'overview' as const, label: 'Overview' },
  { id: 'files' as const, label: 'Files', count: data.value?.files.length },
  { id: 'folders' as const, label: 'Folders', count: data.value?.folders.length },
  { id: 'users' as const, label: 'Customers', count: data.value?.users.length },
  { id: 'keys' as const, label: 'Keys', count: data.value?.apiKeys.length },
  { id: 'settings' as const, label: 'What is allowed' },
]);
const figures = computed(() => {
  const s = data.value?.stats;
  return s ? [
    { title: 'Space used', value: size(s.totalBytes) }, { title: 'Files', value: s.totalFiles }, { title: 'Folders', value: s.totalFolders },
    { title: 'Customers', value: s.activeUsers }, { title: 'Shared', value: s.totalShares }, { title: 'Downloads', value: s.totalDownloads },
  ] : [];
});
const now = computed(() => {
  const x = data.value?.extras;
  return x ? [
    ['Files are kept on', x.storage.driver === 's3' ? 'An S3 storage' : 'This server'], ['Coming in', x.openUploads], ['Phones that can send', x.activeWirelessSessions],
    ['Open pages for files', x.activeFileRequests], ['Older versions kept', x.storedVersions], ['Keys for programs', data.value!.stats.totalApiKeys],
  ] : [];
});

function size(bytes: number): string {
  let at = 0;
  let n = Math.max(0, bytes || 0);
  for (; n >= 1024 && at < 4; at++) n /= 1024;
  return `${n < 10 && at ? n.toFixed(1) : Math.round(n)} ${['B', 'KB', 'MB', 'GB', 'TB'][at]}`;
}
const day = (at: string) => new Date(at).toLocaleDateString(undefined, { dateStyle: 'medium' });

async function run(job?: () => Promise<string | void>) {
  busy.value = true;
  error.value = '';
  notice.value = '';
  try {
    const done = (await job?.()) || '';
    const res = await $fetch<AdminCloudData>('/api/telebey/cloud/admin', { query: { q: q.value.trim() || undefined } });
    data.value = res;
    const { quotaBytes, maxFileBytes, allowedExtensions, blockedExtensions, doors } = res.settings;
    // What somebody is typing stays when only the list is loaded again.
    if (tab.value !== 'settings' || done) {
      form.value = { quotaGb: Math.round((quotaBytes / GB) * 100) / 100, maxFileMb: Math.round(maxFileBytes / MB), allowed: allowedExtensions.join(', '), blocked: blockedExtensions.join(', '), doors: { ...doors } };
    }
    notice.value = done;
  } catch (e) {
    error.value = problem(e);
  } finally {
    busy.value = false;
  }
}

const kinds = (text: string) => text.split(/[,\s]+/).filter(Boolean);
const save = () => run(async () => {
  const f = form.value;
  await $fetch('/api/telebey/cloud/admin', {
    method: 'PUT',
    body: { quotaBytes: Math.round(f.quotaGb * GB), maxFileBytes: Math.round(f.maxFileMb * MB), allowedExtensions: kinds(f.allowed), blockedExtensions: kinds(f.blocked), doors: f.doors },
  });
  return 'Saved. It counts right away.';
});
const act = (body: Record<string, unknown>) => run(async () => (await $fetch<{ message?: string }>('/api/telebey/cloud/admin', { method: 'POST', body })).message || 'Done.');

/** What can't be undone, or stops somebody's work, is asked once more. */
const sure = ref<{ title: string; message: string; label: string; body: Record<string, unknown> } | null>(null);
function go() {
  const { body } = sure.value!;
  sure.value = null;
  void act(body);
}
const remove = (itemType: 'file' | 'folder', { name, hash }: { name: string; hash: string }) => {
  sure.value = {
    title: `Delete “${name}”${itemType === 'folder' ? ' and everything in it' : ''}?`,
    message: 'It is gone for good, also for the customer and everybody they shared it with.',
    label: 'Delete', body: { action: 'delete-item', itemType, hash },
  };
};
const hold = (u: AdminCloudData['users'][number]) => {
  sure.value = {
    title: `Put the Cloud of ${u.name || u.email} on hold?`, message: 'Their links, uploads and keys stop right away. Their files stay, and you can turn it on again.',
    label: 'Put on hold', body: { action: 'ban-user', userId: u.userId, userEmail: u.email },
  };
};
const removeKey = (k: AdminCloudData['apiKeys'][number]) => {
  sure.value = { title: `Remove the key of ${k.userName || k.userEmail}?`, message: 'Programs that use it stop working. The customer can make a new one.', label: 'Remove', body: { action: 'delete-key', keyId: k.id } };
};

onMounted(() => run());
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><Cloud :size="22" /> Telebey Cloud</h1>
        <p class="cms-desc">Files, customers, keys for programs, and what is allowed.</p>
      </div>
      <div class="cms-actions">
        <a :href="`${site}/en/cloud`" target="_blank" rel="noopener noreferrer" class="btn btn-secondary"><ExternalLink :size="15" /> Open Cloud</a>
        <button type="button" class="btn btn-secondary" :disabled="busy" @click="run()"><RefreshCw :size="15" /> Refresh</button>
      </div>
    </div>
    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>

    <nav class="cms-tabs" aria-label="Parts of this page">
      <button v-for="t in tabs" :key="t.id" type="button" :class="['cms-tab', { active: tab === t.id }]" :aria-current="tab === t.id ? 'page' : undefined" @click="tab = t.id">
        {{ t.label }} <span v-if="t.count !== undefined" class="cms-count">{{ t.count }}</span>
      </button>
    </nav>
    <p v-if="!data && busy" class="cms-muted">Loading…</p>

    <form v-if="data && ['files', 'folders', 'users'].includes(tab)" class="cms-toolbar" @submit.prevent="run()">
      <input v-model="q" type="search" class="form-input search-input" placeholder="Search by name or customer" aria-label="Search" />
      <button type="submit" class="btn btn-secondary" :disabled="busy">Search</button>
    </form>

    <template v-if="data && tab === 'overview'">
      <div class="figures"><StatCard v-for="f in figures" :key="f.title" :title="f.title" :value="f.value" /></div>
      <section class="cms-card">
        <h2 class="cms-card-title">Space by kind of file</h2>
        <p v-if="!Object.keys(data.stats.breakdown).length" class="cms-muted">No files yet.</p>
        <dl v-else class="facts"><div v-for="(info, kind) in data.stats.breakdown" :key="kind"><dt>{{ kind }}</dt><dd>{{ size(info.bytes) }}<span class="cms-muted"> in {{ info.count }} {{ info.count === 1 ? 'file' : 'files' }}</span></dd></div></dl>
      </section>
      <section class="cms-card">
        <h2 class="cms-card-title">Right now</h2>
        <dl class="facts"><div v-for="[name, value] in now" :key="name"><dt>{{ name }}</dt><dd>{{ value }}</dd></div></dl>
      </section>
      <section v-if="data.extras" class="cms-card">
        <h2 class="cms-card-title">Latest activity</h2>
        <p v-if="!data.extras.recentActivity.length" class="cms-muted">Nothing happened yet.</p>
        <div class="cms-list">
          <div v-for="e in data.extras.recentActivity.slice(0, 12)" :key="e.id" class="cms-list-item"><span class="grow">{{ DID[e.action] ?? e.action }}: {{ e.itemName }}<span v-if="e.actorName" class="cms-muted">, {{ e.actorName }}</span></span><span class="cms-muted">{{ day(e.createdAt) }}</span></div>
        </div>
      </section>
    </template>

    <div v-else-if="data && tab === 'files'" class="cms-table-wrap">
      <table class="cms-table">
        <thead><tr><th>File</th><th>Customer</th><th>Size</th><th>Downloads</th><th>Where</th><th></th></tr></thead>
        <tbody>
          <tr v-for="f in data.files" :key="f.hash">
            <td :title="f.name">{{ f.name }}</td><td class="cms-muted">{{ f.ownerName || f.ownerEmail }}</td><td>{{ size(f.sizeBytes) }}</td><td>{{ f.downloads }}</td>
            <td>{{ f.trashed ? 'In the trash' : f.isShared ? 'Shared' : 'Private' }}</td>
            <td class="end"><button type="button" class="btn btn-secondary btn-sm" :disabled="busy" @click="remove('file', f)"><Trash2 :size="14" /> Delete</button></td>
          </tr>
          <tr v-if="!data.files.length"><td colspan="6" class="cms-muted">No files here.</td></tr>
        </tbody>
      </table>
    </div>

    <div v-else-if="data && tab === 'folders'" class="cms-table-wrap">
      <table class="cms-table">
        <thead><tr><th>Folder</th><th>Customer</th><th>Where</th><th></th></tr></thead>
        <tbody>
          <tr v-for="f in data.folders" :key="f.hash">
            <td :title="f.name">{{ f.name }}</td><td class="cms-muted">{{ f.ownerName || f.ownerEmail }}</td><td>{{ f.trashed ? 'In the trash' : f.isShared ? 'Shared' : 'Private' }}</td>
            <td class="end"><button type="button" class="btn btn-secondary btn-sm" :disabled="busy" @click="remove('folder', f)"><Trash2 :size="14" /> Delete</button></td>
          </tr>
          <tr v-if="!data.folders.length"><td colspan="4" class="cms-muted">No folders here.</td></tr>
        </tbody>
      </table>
    </div>

    <div v-else-if="data && tab === 'users'" class="cms-table-wrap">
      <table class="cms-table">
        <thead><tr><th>Customer</th><th>Files</th><th>Space used</th><th>Last change</th><th></th></tr></thead>
        <tbody>
          <tr v-for="u in data.users" :key="u.userId">
            <td><strong>{{ u.name || u.email }}</strong><div v-if="u.name && u.email !== u.name" class="cms-muted">{{ u.email }}</div><span v-if="u.banned" class="cms-badge danger" :title="u.banReason">On hold</span></td>
            <td>{{ u.fileCount }}</td><td>{{ size(u.usedBytes) }}<span class="cms-muted"> ({{ u.percent }}%)</span></td><td class="cms-muted">{{ u.lastActive ? day(u.lastActive) : '' }}</td>
            <td class="end">
              <button v-if="u.banned" type="button" class="btn btn-secondary btn-sm" :disabled="busy" @click="act({ action: 'unban-user', userId: u.userId })">Turn on again</button>
              <button v-else type="button" class="btn btn-secondary btn-sm" :disabled="busy" @click="hold(u)">Put on hold</button>
            </td>
          </tr>
          <tr v-if="!data.users.length"><td colspan="5" class="cms-muted">Nobody here.</td></tr>
        </tbody>
      </table>
    </div>

    <div v-else-if="data && tab === 'keys'" class="cms-table-wrap">
      <table class="cms-table">
        <thead><tr><th>Customer</th><th>Key</th><th>Requests</th><th>Last used</th><th></th></tr></thead>
        <tbody>
          <tr v-for="k in data.apiKeys" :key="k.id">
            <td><strong>{{ k.userName || k.userEmail }}</strong><div v-if="k.userName && k.userEmail !== k.userName" class="cms-muted">{{ k.userEmail }}</div><span v-if="k.blocked" class="cms-badge danger">Blocked</span></td>
            <td class="cms-mono">{{ k.keyPrefix }}</td><td>{{ k.requests }}</td><td class="cms-muted">{{ k.lastUsedAt ? day(k.lastUsedAt) : 'Never' }}</td>
            <td class="end">
              <button type="button" class="btn btn-secondary btn-sm" :disabled="busy" @click="act({ action: 'toggle-key', keyId: k.id, blocked: !k.blocked })">{{ k.blocked ? 'Unblock' : 'Block' }}</button>
              <button type="button" class="btn btn-secondary btn-sm" :disabled="busy" @click="removeKey(k)"><Trash2 :size="14" /> Remove</button>
            </td>
          </tr>
          <tr v-if="!data.apiKeys.length"><td colspan="5" class="cms-muted">No keys yet.</td></tr>
        </tbody>
      </table>
    </div>

    <form v-else-if="data && tab === 'settings'" class="cms-card rules" @submit.prevent="save">
      <div class="cms-form">
        <label class="cms-field w-half"><span class="cms-label">Space for each customer, in GB</span><input v-model.number="form.quotaGb" type="number" min="0.05" step="any" class="form-input" required /></label>
        <label class="cms-field w-half"><span class="cms-label">Biggest file, in MB</span><input v-model.number="form.maxFileMb" type="number" min="1" step="1" class="form-input" required /></label>
        <label class="cms-field w-full"><span class="cms-label">Kinds of files that may come in</span><textarea v-model="form.allowed" rows="4" class="form-input" required />
          <span class="cms-hint">Anything that isn’t here is refused. The server also looks inside a file, so a program with another name doesn’t get in.</span></label>
        <label class="cms-field w-full"><span class="cms-label">Never allowed</span><textarea v-model="form.blocked" rows="2" class="form-input" />
          <span class="cms-hint">These stay out, also when they are in the list above. Web pages and programs can harm whoever opens them.</span></label>
      </div>
      <fieldset class="doors">
        <legend class="cms-label">What customers can use</legend>
        <label v-for="d in DOORS" :key="d.id" class="door"><span class="cms-switch"><input v-model="form.doors[d.id]" type="checkbox" role="switch" /><span /></span><span>{{ d.label }}<span class="cms-hint">{{ d.hint }}</span></span></label>
      </fieldset>
      <button type="submit" class="btn btn-primary" :disabled="busy"><Save :size="15" /> Save</button>
    </form>

    <ConfirmDialog :is-open="!!sure" danger :title="sure?.title ?? ''" :message="sure?.message ?? ''" :confirm-label="sure?.label" @confirm="go" @cancel="sure = null" />
  </div>
</template>

<style scoped>
.figures { display: grid; grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr)); gap: 1rem; }
.facts { display: grid; grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr)); gap: 1rem; margin: 0; }
.facts dt { font-size: 0.8125rem; color: var(--muted-foreground); }
.facts dt::first-letter { text-transform: uppercase; }
.facts dd { margin: 0; font-weight: 600; }
.facts dd span { font-weight: 400; }
.end { text-align: right; }
.end .btn + .btn { margin-left: 0.5rem; }
.rules { max-width: 46rem; }
.rules > .btn { align-self: flex-start; }
.doors { border: 0; padding: 0; margin: 0; display: grid; gap: 0.875rem; }
.doors legend { margin-bottom: 0.75rem; }
.door { display: flex; align-items: flex-start; gap: 0.75rem; font-size: 0.875rem; cursor: pointer; }
.door .cms-hint { display: block; }
</style>
