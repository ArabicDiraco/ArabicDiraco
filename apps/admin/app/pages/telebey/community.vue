<script setup lang="ts">
import { MessageSquare, RefreshCw, Trash2 } from 'lucide-vue-next';

useHead({ title: 'Telebey Community & Inbox' });

interface CommunityPost {
  id: string;
  authorName: string;
  authorUsername: string;
  role: string;
  content: string;
  topic: string;
  likes: number;
  replies: Array<{ id: string; authorName: string; content: string; createdAt: string }>;
  createdAt: string;
}

interface SupportMessage {
  id: string;
  kind: 'support' | 'homenet' | 'delete';
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved';
  createdAt: string;
  /** Who sent it while signed in. Without it anybody can have typed that address. */
  account: { email: string; sure: boolean } | null;
}

const { problem } = useTelebey();
const { query } = useRoute();
const tab = ref<'community' | 'inbox'>(query.tab === 'inbox' ? 'inbox' : 'community');
const posts = ref<CommunityPost[]>([]);
const messages = ref<SupportMessage[]>([]);
const loading = ref(true);
const error = ref('');
const notice = ref('');
const deletingPost = ref<CommunityPost | null>(null);
/** The bots in Slack give only the number of a question, with a link to it here. */
const find = ref(String(query.find ?? ''));
const found = computed(() => {
  const q = find.value.trim().toLowerCase();
  return q ? messages.value.filter((m) => `${m.id} ${m.name} ${m.email} ${m.subject} ${m.message}`.toLowerCase().includes(q)) : messages.value;
});

async function load() {
  loading.value = true;
  try {
    const [cRes, mRes] = await Promise.all([
      $fetch<{ posts: CommunityPost[] }>('/api/telebey/community'),
      $fetch<{ items: SupportMessage[] }>('/api/telebey/messages'),
    ]);
    posts.value = cRes.posts;
    messages.value = mRes.items;
    error.value = '';
  } catch (e) {
    error.value = problem(e);
  } finally {
    loading.value = false;
  }
}

async function confirmDeletePost() {
  const target = deletingPost.value;
  deletingPost.value = null;
  if (!target) return;
  try {
    await $fetch(`/api/telebey/community/${target.id}`, { method: 'DELETE' });
    notice.value = `Removed community post by ${target.authorName}.`;
    await load();
  } catch (e) {
    error.value = problem(e);
  }
}

async function setMsgStatus(m: SupportMessage, status: SupportMessage['status']) {
  try {
    await $fetch(`/api/telebey/messages/${m.id}`, { method: 'PATCH', body: { status } });
    notice.value = `Ticket ${m.id} marked ${status}.`;
    await load();
  } catch (e) {
    error.value = problem(e);
  }
}

onMounted(load);
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><MessageSquare :size="22" /> Telebey Community &amp; Inbox</h1>
        <p class="cms-desc">
          Moderate real user discussions from /community and manage live Support (/mail) &amp; HomeNet requests.
        </p>
      </div>
      <button type="button" class="btn btn-secondary" :disabled="loading" @click="load">
        <RefreshCw :size="15" /> Refresh
      </button>
    </div>

    <div class="tb-tabs">
      <button type="button" :class="['tb-tab', { active: tab === 'community' }]" @click="tab = 'community'">
        Community Posts ({{ posts.length }})
      </button>
      <button type="button" :class="['tb-tab', { active: tab === 'inbox' }]" @click="tab = 'inbox'">
        Support &amp; HomeNet Inbox ({{ messages.length }})
      </button>
    </div>

    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>
    <p v-if="loading && !posts.length && !messages.length" class="cms-muted">Loading…</p>

    <div v-if="tab === 'community'" class="tb-stack">
      <article v-for="p in posts" :key="p.id" class="cms-card tb-post">
        <div class="tb-post-top">
          <div>
            <strong>{{ p.authorName }}</strong>
            <span v-if="p.authorUsername" class="cms-muted"> @{{ p.authorUsername }}</span>
            <span class="tb-chip">{{ p.topic }}</span>
          </div>
          <div class="tb-post-right">
            <span class="cms-muted">{{ new Date(p.createdAt).toLocaleString() }}</span>
            <button type="button" class="cms-icon-btn" title="Delete post" @click="deletingPost = p">
              <Trash2 :size="16" />
            </button>
          </div>
        </div>
        <p class="tb-post-text">{{ p.content }}</p>
        <div class="cms-muted tb-post-stats">{{ p.likes }} likes · {{ p.replies.length }} replies</div>
      </article>
      <div v-if="!loading && posts.length === 0" class="cms-card cms-muted">
        No user discussions posted on /community yet.
      </div>
    </div>

    <template v-else>
    <input v-model="find" type="search" class="form-input" placeholder="Search by number, name, email address or words" aria-label="Search the inbox" />
    <div class="cms-card tb-table-wrap">
      <table class="tb-table cms-cards">
        <thead>
          <tr>
            <th>Ticket</th>
            <th>From</th>
            <th>Subject &amp; Message</th>
            <th>Status</th>
            <th>Received</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="m in found" :key="m.id">
            <td>
              <div class="mono"><strong>{{ m.id }}</strong></div>
              <span class="tb-chip">{{ m.kind }}</span>
            </td>
            <td data-label="From">
              <div>
              <div>{{ m.name }}</div>
              <div class="cms-muted">{{ m.email }}</div>
              <div class="cms-muted tb-who">{{ !m.account ? 'Not signed in, so anybody can have typed this address.' : m.account.sure ? 'Signed in, address confirmed.' : `Signed in${m.account.email && m.account.email !== m.email ? ` as ${m.account.email}` : ''}, address not confirmed.` }}</div>
              </div>
            </td>
            <td data-label="Message">
              <div>
              <div><strong>{{ m.subject }}</strong></div>
              <div class="cms-muted tb-msg-body">{{ m.message }}</div>
              </div>
            </td>
            <td data-label="Status">
              <select
                :aria-label="`Status of ${m.id}`"
                class="form-input tb-sel"
                :value="m.status"
                @change="setMsgStatus(m, ($event.target as HTMLSelectElement).value as SupportMessage['status'])"
              >
                <option value="open">Open</option>
                <option value="in_progress">In Progress</option>
                <option value="resolved">Resolved</option>
              </select>
            </td>
            <td data-label="Received"><span class="mono cms-muted">{{ new Date(m.createdAt).toLocaleString() }}</span></td>
          </tr>
          <tr v-if="!loading && !found.length">
            <td colspan="5" class="cms-muted">{{ messages.length ? 'Nothing found.' : 'No support or HomeNet requests yet.' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    </template>

    <ConfirmDialog
      :is-open="!!deletingPost"
      danger
      :title="`Delete post by ${deletingPost?.authorName}?`"
      message="This permanently deletes the discussion and its replies from /community."
      confirm-label="Delete"
      @confirm="confirmDeletePost"
      @cancel="deletingPost = null"
    />
  </div>
</template>

<style scoped>
.tb-tabs { display: flex; gap: 0.5rem; margin-bottom: 1rem; }
.tb-tab { border: 1px solid var(--color-border, #e5e7eb); background: #fff; padding: 0.5rem 1rem; border-radius: 999px; font-weight: 600; font-size: 0.86rem; cursor: pointer; }
.tb-tab.active { background: #111827; color: #fff; border-color: #111827; }
.tb-stack { display: grid; gap: 0.85rem; }
.tb-post { display: grid; gap: 0.6rem; }
.tb-post-top { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; flex-wrap: wrap; }
.tb-post-right { display: flex; align-items: center; gap: 0.6rem; }
.tb-post-text { margin: 0; white-space: pre-wrap; line-height: 1.55; }
.tb-post-stats { font-size: 0.82rem; }
.tb-chip { display: inline-block; margin-left: 0.45rem; padding: 0.15rem 0.55rem; border-radius: 999px; background: #eff6ff; color: #1d4ed8; font-size: 0.72rem; font-weight: 700; text-transform: uppercase; }
.tb-table-wrap { overflow-x: auto; padding: 0; }
.tb-table { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
.tb-table th, .tb-table td { text-align: left; padding: 0.8rem 0.9rem; border-bottom: 1px solid var(--color-border, #e5e7eb); vertical-align: top; }
.tb-table th { font-size: 0.74rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--color-text-muted, #64748b); }
.tb-who { font-size: 0.75rem; max-width: 15rem; }
.tb-msg-body { white-space: pre-wrap; overflow-wrap: anywhere; max-width: 360px; margin-top: 0.2rem; }
.tb-sel { max-width: 145px; padding: 0.3rem 0.5rem; font-size: 0.82rem; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.8rem; }
@media (max-width: 640px) {
  .tb-table.cms-cards { padding: 0 1rem; }
  .tb-table.cms-cards tr:first-child { border-top: 0; }
  .tb-table.cms-cards td { padding: 0.25rem 0; border: 0; }
}
</style>
