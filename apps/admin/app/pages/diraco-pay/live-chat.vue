<script setup lang="ts">
useHead({ title: 'Live Chat' });

/** Live Chat for the Diraco Pay website and the apps: inbox, replies, internal notes, status, and the SDK keys. */
const { call, stream } = useDiracoPayApi();
const summary = ref<ChatSummary | null>(null);
const filter = ref<'' | ChatStatus>('open');
const q = ref('');
const selected = ref<string | null>(null);
const conv = ref<ChatConversation | null>(null);
const messages = ref<ChatMessage[]>([]);
const reply = ref('');
const internal = ref(false);
const typing = ref('');
const live = ref(false);
const error = ref('');
const keys = ref<ChatSdkKey[]>([]);
const newKeyName = ref('');
const newSecret = ref('');
const showKeys = ref(false);
let typingTimer: ReturnType<typeof setTimeout> | undefined;

async function loadList() {
  const p = new URLSearchParams();
  if (filter.value) p.set('status', filter.value);
  if (q.value.trim()) p.set('q', q.value.trim());
  try {
    summary.value = await call<ChatSummary>(`/api/v1/admin/live-chat/conversations?${p}`);
  } catch (err) {
    error.value = payError(err);
  }
}

async function open(id: string) {
  selected.value = id;
  error.value = '';
  try {
    const r = await call<{ conversation: ChatConversation; messages: ChatMessage[] }>(`/api/v1/admin/live-chat/conversations/${encodeURIComponent(id)}`);
    conv.value = r.conversation;
    messages.value = r.messages;
    if (r.conversation.unreadForAgent) await call(`/api/v1/admin/live-chat/conversations/${encodeURIComponent(id)}/read`, { method: 'POST', body: {} });
    await nextTick();
    document.querySelector('.chat-msgs')?.scrollTo({ top: 1e9 });
  } catch (err) {
    error.value = payError(err);
  }
}

async function send() {
  const body = reply.value.trim();
  if (!body || !selected.value) return;
  try {
    const r = await call<{ conversation: ChatConversation; message: ChatMessage }>(`/api/v1/admin/live-chat/conversations/${encodeURIComponent(selected.value)}/messages`, {
      method: 'POST', body: { body, internal: internal.value, clientMessageId: crypto.randomUUID() },
    });
    reply.value = '';
    conv.value = r.conversation;
    if (!messages.value.some((m) => m.id === r.message.id)) messages.value.push(r.message);
  } catch (err) {
    error.value = payError(err);
  }
}

async function patch(body: Record<string, unknown>) {
  if (!selected.value) return;
  try {
    const r = await call<{ conversation: ChatConversation }>(`/api/v1/admin/live-chat/conversations/${encodeURIComponent(selected.value)}`, { method: 'PATCH', body });
    conv.value = r.conversation;
    await open(selected.value);
    await loadList();
  } catch (err) {
    error.value = payError(err);
  }
}

function onInput() {
  if (!selected.value || internal.value) return;
  const id = selected.value;
  if (!typingTimer) call(`/api/v1/admin/live-chat/conversations/${encodeURIComponent(id)}/typing`, { method: 'POST', body: { isTyping: true } }).catch(() => {});
  clearTimeout(typingTimer);
  typingTimer = setTimeout(() => {
    typingTimer = undefined;
    call(`/api/v1/admin/live-chat/conversations/${encodeURIComponent(id)}/typing`, { method: 'POST', body: { isTyping: false } }).catch(() => {});
  }, 2500);
}

async function loadKeys() {
  try {
    keys.value = (await call<{ keys: ChatSdkKey[] }>('/api/v1/admin/live-chat/keys')).keys;
  } catch (err) {
    error.value = payError(err);
  }
}

async function createKey() {
  error.value = '';
  try {
    const r = await call<{ key: ChatSdkKey; secret: string }>('/api/v1/admin/live-chat/keys', { method: 'POST', body: { name: newKeyName.value } });
    newSecret.value = r.secret;
    newKeyName.value = '';
    await loadKeys();
  } catch (err) {
    error.value = payError(err);
  }
}

async function revokeKey(k: ChatSdkKey) {
  if (!confirm(`Revoke "${k.name}"? Apps using it can no longer start chats.`)) return;
  try {
    await call(`/api/v1/admin/live-chat/keys/${encodeURIComponent(k.id)}`, { method: 'DELETE' });
    await loadKeys();
  } catch (err) {
    error.value = payError(err);
  }
}

let stop: (() => void) | undefined;
onMounted(() => {
  loadList();
  stop = stream('/api/v1/admin/live-chat/stream', (e) => {
    if (e.type === 'message.created') {
      const m = e.message as ChatMessage;
      if (m.conversationId === selected.value && !messages.value.some((x) => x.id === m.id)) {
        messages.value.push(m);
        conv.value = e.conversation as ChatConversation;
        if (m.senderRole === 'customer') call(`/api/v1/admin/live-chat/conversations/${encodeURIComponent(m.conversationId)}/read`, { method: 'POST', body: {} }).catch(() => {});
        nextTick(() => document.querySelector('.chat-msgs')?.scrollTo({ top: 1e9, behavior: 'smooth' }));
      }
      loadList();
    } else if (e.type === 'conversation.updated') {
      const c = e.conversation as ChatConversation;
      if (c.id === selected.value) conv.value = c;
      loadList();
    } else if (e.type === 'typing' && e.conversationId === selected.value && e.senderRole === 'customer') {
      typing.value = e.isTyping ? `${e.senderName || 'Customer'} is typing…` : '';
    }
  }, (s) => (live.value = s));
});
onBeforeUnmount(() => { stop?.(); clearTimeout(typingTimer); });
watch(filter, loadList);
watch(showKeys, (v) => v && loadKeys());
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div><h1 class="cms-title">Live Chat</h1><p class="cms-desc">Chats from the Diraco Pay website and the apps. <span class="cms-badge" :class="live ? 'published' : 'archived'">{{ live ? 'Live' : 'Reconnecting' }}</span></p></div>
      <div class="cms-actions"><button type="button" class="btn btn-secondary" @click="showKeys = !showKeys">{{ showKeys ? 'Back to inbox' : 'SDK keys' }}</button></div>
    </div>
    <PayTabs />
    <p v-if="error" class="cms-error">{{ error }}</p>

    <section v-if="showKeys" class="cms-card">
      <h2 class="cms-card-title">SDK keys</h2>
      <p class="cms-muted">Apps and websites start chats with an SDK key (header X-Diraco-Chat-Key). Creating and revoking keys needs an admin.</p>
      <p v-if="newSecret" class="cms-success">New key, shown once only: <code class="cms-mono">{{ newSecret }}</code></p>
      <form class="chat-row" @submit.prevent="createKey">
        <input v-model="newKeyName" class="form-input" required placeholder="Name, e.g. Diro iOS Production" aria-label="Key name" />
        <button type="submit" class="btn btn-primary">Create key</button>
      </form>
      <div class="cms-table-wrap"><table class="cms-table">
        <thead><tr><th>Name</th><th>Key</th><th>Last used</th><th>State</th><th></th></tr></thead>
        <tbody><tr v-for="k in keys" :key="k.id">
          <td>{{ k.name }}<div class="cms-muted">{{ k.createdBy }} · {{ payDate(k.createdAt) }}</div></td>
          <td><code>{{ k.prefix }}…</code></td>
          <td class="cms-muted">{{ k.lastUsedAt ? payDate(k.lastUsedAt) : 'Never' }}</td>
          <td><span class="cms-badge" :class="k.revokedAt ? 'danger' : 'published'">{{ k.revokedAt ? 'Revoked' : 'Active' }}</span></td>
          <td><button v-if="!k.revokedAt" type="button" class="btn btn-ghost btn-sm" @click="revokeKey(k)">Revoke</button></td>
        </tr></tbody>
      </table></div>
    </section>

    <div v-else class="chat">
      <aside class="cms-card chat-list">
        <div class="cms-tabs chat-filter">
          <button v-for="s in (['open', 'pending', 'resolved', ''] as const)" :key="s" type="button" class="cms-tab" :class="{ active: filter === s }" @click="filter = s">
            {{ s ? chatStatusLabel(s) : 'All' }}<template v-if="summary && s"> ({{ summary.counts[s] }})</template>
          </button>
        </div>
        <form @submit.prevent="loadList"><input v-model="q" class="form-input" placeholder="Search name, email or text" aria-label="Search" /></form>
        <ul>
          <li v-for="c in summary?.conversations ?? []" :key="c.id">
            <button type="button" class="chat-item" :class="{ on: c.id === selected }" @click="open(c.id)">
              <span class="chat-name">{{ c.customer.name }} <b v-if="c.unreadForAgent" class="chat-unread">{{ c.unreadForAgent }}</b></span>
              <span class="cms-muted chat-prev">{{ c.lastMessagePreview }}</span>
              <span class="cms-muted chat-meta">{{ c.customer.platform }} · {{ payDate(c.lastMessageAt) }}</span>
            </button>
          </li>
          <li v-if="summary && !summary.conversations.length" class="cms-muted">No chats.</li>
        </ul>
      </aside>

      <section class="cms-card chat-main">
        <template v-if="conv">
          <div class="chat-head">
            <div>
              <h2 class="cms-card-title">{{ conv.customer.name }}</h2>
              <p class="cms-muted">{{ conv.customer.email ?? '' }} · {{ conv.customer.platform }}{{ conv.customer.appVersion ? ` ${conv.customer.appVersion}` : '' }}{{ conv.subject ? ` · ${conv.subject}` : '' }}</p>
            </div>
            <div class="chat-actions">
              <span class="cms-muted">{{ conv.assignedAgent ? `Assigned to ${conv.assignedAgent}` : 'Unassigned' }}</span>
              <select class="form-input" :value="conv.status" aria-label="Status" @change="patch({ status: ($event.target as HTMLSelectElement).value })">
                <option value="open">Open</option><option value="pending">Waiting</option><option value="resolved">Resolved</option>
              </select>
            </div>
          </div>
          <div class="chat-msgs">
            <div v-for="m in messages" :key="m.id" class="chat-msg" :class="[m.senderRole, { note: m.internal }]">
              <span class="chat-who">{{ m.internal ? 'Internal note · ' : '' }}{{ m.senderName }} · {{ payDate(m.createdAt) }}</span>
              <p>{{ m.body }}</p>
            </div>
          </div>
          <p class="cms-muted chat-typing">{{ typing }}</p>
          <form class="chat-reply" @submit.prevent="send">
            <textarea v-model="reply" class="form-input" rows="3" :placeholder="internal ? 'Internal note (only staff see this)' : 'Reply to the customer'" aria-label="Message" @input="onInput" @keydown.enter.exact.prevent="send" />
            <div class="chat-row">
              <label class="cms-muted"><input v-model="internal" type="checkbox" /> Internal note</label>
              <button type="submit" class="btn btn-primary" :disabled="!reply.trim()">{{ internal ? 'Add note' : 'Send' }}</button>
            </div>
          </form>
        </template>
        <p v-else class="cms-muted">Choose a chat.</p>
      </section>
    </div>
  </div>
</template>

<style scoped>
.chat { display: grid; grid-template-columns: minmax(16rem, 22rem) 1fr; gap: 1rem; align-items: start; }
.chat-list ul { list-style: none; margin: 0.75rem 0 0; padding: 0; display: grid; gap: 0.25rem; max-height: 65vh; overflow-y: auto; }
.chat-filter { margin-bottom: 0.75rem; flex-wrap: wrap; }
.chat-item { display: grid; gap: 0.15rem; width: 100%; text-align: left; padding: 0.6rem 0.75rem; border-radius: var(--radius-md); background: none; border: 0; cursor: pointer; color: inherit; font: inherit; }
.chat-item:hover, .chat-item.on { background: var(--bg-secondary); }
.chat-name { font-weight: 600; display: flex; justify-content: space-between; }
.chat-unread { background: var(--foreground); color: var(--bg-card); border-radius: 999px; padding: 0 0.45rem; font-size: 0.75rem; }
.chat-prev { font-size: 0.8125rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.chat-meta { font-size: 0.75rem; }
.chat-head { display: flex; justify-content: space-between; gap: 1rem; flex-wrap: wrap; }
.chat-actions { display: flex; align-items: center; gap: 0.75rem; }
.chat-actions .form-input { width: auto; }
.chat-msgs { display: flex; flex-direction: column; gap: 0.5rem; max-height: 52vh; overflow-y: auto; margin: 1rem 0 0.25rem; padding-right: 0.25rem; }
.chat-msg { max-width: 75%; padding: 0.55rem 0.8rem; border-radius: 1rem; background: var(--bg-secondary); }
.chat-msg p { margin: 0.15rem 0 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.chat-msg.agent { align-self: flex-end; background: var(--foreground); color: var(--bg-card); }
.chat-msg.agent .chat-who { color: inherit; opacity: 0.75; }
.chat-msg.system { align-self: center; background: none; font-size: 0.8125rem; color: var(--muted-foreground); text-align: center; }
.chat-msg.note { align-self: flex-end; background: #fff6d6; color: #5c4600; }
.chat-who { font-size: 0.75rem; color: var(--muted-foreground); }
.chat-typing { min-height: 1.2rem; font-size: 0.8125rem; }
.chat-reply { display: grid; gap: 0.5rem; }
.chat-row { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; margin: 0.75rem 0; }
@media (max-width: 860px) { .chat { grid-template-columns: 1fr; } }
</style>
