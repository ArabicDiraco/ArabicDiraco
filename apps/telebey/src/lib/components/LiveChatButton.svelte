<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte';
  import { l, t } from '$lib/i18n';

  export let user: { displayName?: string; email?: string } | null = null;

  interface ChatMessage {
    id: string;
    seq: number;
    senderRole: 'visitor' | 'agent' | 'system';
    senderName: string;
    body: string;
    deliveryStatus: 'pending' | 'delivered' | 'failed';
    createdAt: string;
  }

  interface StoredSession {
    conversationId: string;
    visitorToken: string;
    name: string;
    email: string;
  }

  const STORAGE_KEY = 'telebey_livechat_session_v1';

  let open = false;
  let conversationId = '';
  let visitorToken = '';
  let name = '';
  let email = '';
  let draft = '';
  let messages: ChatMessage[] = [];
  let sending = false;
  let error = '';
  let statusNotice = '';
  let connected = false;
  let unread = 0;

  let listEl: HTMLDivElement | null = null;
  let es: EventSource | null = null;
  let pollTimer: ReturnType<typeof setInterval> | null = null;

  $: if (user && !name) name = user.displayName || '';
  $: if (user && !email) email = user.email || '';

  function newId(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return `cm_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }

  function saveSession() {
    if (typeof localStorage === 'undefined') return;
    if (!conversationId || !visitorToken) {
      localStorage.removeItem(STORAGE_KEY);
      return;
    }
    const payload: StoredSession = { conversationId, visitorToken, name, email };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }

  function mergeMessage(incoming: ChatMessage) {
    const idx = messages.findIndex((m) => m.id === incoming.id);
    if (idx >= 0) {
      messages = messages.map((m, i) => (i === idx ? incoming : m));
    } else {
      messages = [...messages, incoming].sort((a, b) => a.seq - b.seq);
      if (incoming.senderRole === 'agent' && !open) {
        unread += 1;
      }
    }
    void scrollToBottom();
  }

  async function scrollToBottom() {
    await tick();
    if (listEl) listEl.scrollTop = listEl.scrollHeight;
  }

  function disconnectStream() {
    if (es) {
      es.close();
      es = null;
    }
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    connected = false;
  }

  async function loadHistory(sinceSeq = 0) {
    if (!conversationId || !visitorToken) return;
    try {
      const qs = sinceSeq > 0 ? `?sinceSeq=${sinceSeq}` : '';
      const res = await fetch(`/api/telebey/livechat/conversations/${encodeURIComponent(conversationId)}${qs}`, {
        headers: { 'x-livechat-token': visitorToken }
      });
      if (res.status === 403) {
        // Conversation expired or invalid token -> reset cleanly
        resetLocalSession();
        return;
      }
      if (!res.ok) return;
      const payload = await res.json();
      if (Array.isArray(payload.messages)) {
        for (const msg of payload.messages as ChatMessage[]) mergeMessage(msg);
      }
    } catch {
      /* offline or transient; SSE / poll will recover */
    }
  }

  function connectStream() {
    if (!conversationId || !visitorToken || typeof EventSource === 'undefined') return;
    disconnectStream();
    const lastSeq = messages.length ? messages[messages.length - 1].seq : 0;
    const url = `/api/telebey/livechat/conversations/${encodeURIComponent(conversationId)}/stream?token=${encodeURIComponent(visitorToken)}&sinceSeq=${lastSeq}`;
    const source = new EventSource(url);
    es = source;

    source.addEventListener('ready', () => {
      connected = true;
    });

    source.addEventListener('message', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as { message?: ChatMessage };
        if (data.message) mergeMessage(data.message);
      } catch {
        /* ignore malformed event */
      }
    });

    source.addEventListener('status', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as { messageId?: string; deliveryStatus?: 'pending' | 'delivered' | 'failed' };
        if (data.messageId && data.deliveryStatus) {
          messages = messages.map((m) => (m.id === data.messageId ? { ...m, deliveryStatus: data.deliveryStatus! } : m));
          if (data.deliveryStatus === 'delivered') statusNotice = '';
        }
      } catch {
        /* ignore */
      }
    });

    source.onerror = () => {
      connected = false;
    };

    // Light fallback sync every 30s in case a proxy drops an idle SSE packet
    pollTimer = setInterval(() => {
      const seq = messages.length ? messages[messages.length - 1].seq : 0;
      void loadHistory(seq);
    }, 30_000);
  }

  function resetLocalSession() {
    disconnectStream();
    conversationId = '';
    visitorToken = '';
    messages = [];
    error = '';
    statusNotice = '';
    unread = 0;
    saveSession();
  }

  async function startNewChat() {
    if (conversationId && visitorToken) {
      await fetch(`/api/telebey/livechat/conversations/${encodeURIComponent(conversationId)}/close`, {
        method: 'POST',
        headers: { 'x-livechat-token': visitorToken }
      }).catch(() => {});
    }
    resetLocalSession();
  }

  function toggleOpen() {
    open = !open;
    if (open) {
      unread = 0;
      void scrollToBottom();
    }
  }

  async function sendMessage() {
    error = '';
    statusNotice = '';
    const text = draft.trim();
    if (!text || sending) return;
    if (!conversationId && !user && !name.trim()) {
      error = $t('Please enter your name to start the chat.');
      return;
    }

    const clientMsgId = newId();
    sending = true;
    try {
      const res = await fetch('/api/telebey/livechat/messages', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'idempotency-key': clientMsgId,
          ...(visitorToken ? { 'x-livechat-token': visitorToken } : {})
        },
        body: JSON.stringify({
          conversationId: conversationId || undefined,
          visitorToken: visitorToken || undefined,
          name: name.trim() || user?.displayName || 'Website Visitor',
          email: email.trim() || user?.email || '',
          pageUrl: typeof window !== 'undefined' ? window.location.pathname : '',
          message: text,
          clientMsgId
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || $t('Could not send your message.'));
      }

      const wasNew = !conversationId;
      if (data.conversation?.id) conversationId = data.conversation.id;
      if (data.visitorToken) visitorToken = data.visitorToken;
      saveSession();

      if (data.message) mergeMessage(data.message as ChatMessage);
      draft = '';

      if (data.slack?.queued) {
        statusNotice = $t('Your message is saved and queued — our team will receive it shortly.');
      } else if (data.slack && !data.slack.delivered && !data.slack.configured) {
        statusNotice = $t('Message saved. Live support is currently offline — please leave your email or use the support form.');
      }

      if (wasNew && conversationId && visitorToken) {
        connectStream();
      }
    } catch (e) {
      error = e instanceof Error ? $t(e.message) : $t('Could not send your message.');
    } finally {
      sending = false;
    }
  }

  function onComposerKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  }

  function fmtTime(iso: string): string {
    try {
      return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  }

  onMount(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StoredSession>;
        if (parsed.conversationId && parsed.visitorToken) {
          conversationId = parsed.conversationId;
          visitorToken = parsed.visitorToken;
          if (!name && parsed.name) name = parsed.name;
          if (!email && parsed.email) email = parsed.email;
          void loadHistory(0).then(() => {
            if (conversationId && visitorToken) connectStream();
          });
        }
      }
    } catch {
      /* ignore storage restrictions */
    }
  });

  onDestroy(() => {
    disconnectStream();
  });
</script>

<div class="tb-chat" aria-live="polite">
  {#if open}
    <div class="tb-chat__panel" role="dialog" aria-label={$t('Live chat with Telebey')}>
      <header class="tb-chat__head">
        <div>
          <strong>{$t('Telebey Live Chat')}</strong>
          <span class="tb-chat__status">
            <i class="tb-chat__dot" class:on={connected || !conversationId} aria-hidden="true"></i>
            {#if conversationId}
              {connected ? $t('Connected — replies appear here live') : $t('Reconnecting…')}
            {:else}
              {$t('Chat live with our support team')}
            {/if}
          </span>
        </div>
        <div class="tb-chat__head-actions">
          {#if conversationId}
            <button type="button" class="tb-chat__new" on:click={startNewChat} title={$t('Start a new chat')}>
              {$t('New')}
            </button>
          {/if}
          <button type="button" class="tb-chat__close" aria-label={$t('Close')} on:click={() => (open = false)}>×</button>
        </div>
      </header>

      {#if conversationId || messages.length > 0}
        <div class="tb-chat__messages" bind:this={listEl}>
          {#each messages as msg (msg.id)}
            <div class="tb-msg" class:tb-msg--visitor={msg.senderRole === 'visitor'} class:tb-msg--agent={msg.senderRole === 'agent'}>
              {#if msg.senderRole === 'agent'}
                <span class="tb-msg__who">{msg.senderName || $t('Telebey Support')}</span>
              {/if}
              <div class="tb-msg__bubble">{msg.body}</div>
              <span class="tb-msg__meta">
                {fmtTime(msg.createdAt)}
                {#if msg.senderRole === 'visitor' && msg.deliveryStatus === 'pending'}
                  · {$t('Queued…')}
                {/if}
              </span>
            </div>
          {/each}
        </div>

        {#if statusNotice}<p class="tb-chat__notice" role="status">{statusNotice}</p>{/if}
        {#if error}<p class="tb-chat__err tb-chat__err--bar" role="alert">{error}</p>{/if}

        <form class="tb-chat__composer" on:submit|preventDefault={sendMessage}>
          <textarea
            class="tb-chat__input"
            rows="2"
            bind:value={draft}
            on:keydown={onComposerKeydown}
            placeholder={$t('Write a reply…')}
            aria-label={$t('Write a reply')}
            disabled={sending}
          ></textarea>
          <button type="submit" class="btn btn--small tb-chat__send" disabled={sending || !draft.trim()}>
            {sending ? '…' : $t('Send')}
          </button>
        </form>
        <div class="tb-chat__subfoot">
          <a class="link" href={$l('/mail')} on:click={() => (open = false)}>{$t('Open support form')}</a>
        </div>
      {:else}
        <div class="tb-chat__body">
          <form on:submit|preventDefault={sendMessage}>
            {#if !user}
              <label>
                <span>{$t('Your name')}</span>
                <input class="input" type="text" bind:value={name} required placeholder={$t('Full name')} />
              </label>
              <label>
                <span>{$t('Email (optional)')}</span>
                <input class="input" type="email" bind:value={email} placeholder="name@example.com" />
              </label>
            {/if}
            <label>
              <span>{$t('How can we help?')}</span>
              <textarea
                class="input"
                rows="3"
                bind:value={draft}
                on:keydown={onComposerKeydown}
                required
                placeholder={$t('Ask about eSIM setup, HomeNet, orders or billing…')}
              ></textarea>
            </label>
            {#if statusNotice}<p class="tb-chat__notice" role="status">{statusNotice}</p>{/if}
            {#if error}<p class="tb-chat__err" role="alert">{error}</p>{/if}
            <div class="tb-chat__foot">
              <a class="link" href={$l('/mail')} on:click={() => (open = false)}>{$t('Open support form')}</a>
              <button type="submit" class="btn btn--small" disabled={sending || !draft.trim()}>
                {sending ? $t('Sending…') : $t('Start chat')}
              </button>
            </div>
          </form>
        </div>
      {/if}
    </div>
  {/if}

  <button
    type="button"
    class="tb-chat__fab"
    aria-expanded={open}
    aria-label={$t('Message us')}
    on:click={toggleOpen}
  >
    <img src="/icon-196.png" alt="" class="tb-chat__logo" width="46" height="46" />
    <span>{$t('Message us')}</span>
    {#if unread > 0}
      <em class="tb-chat__badge" aria-label={$t('{n} unread replies', { n: unread })}>{unread}</em>
    {/if}
  </button>
</div>

<style>
  .tb-chat {
    position: fixed;
    z-index: 60;
    inset-inline-end: max(var(--gutter, 1.5rem), calc((100vw - var(--container-max, 1152px)) / 2 + var(--gutter, 1.5rem)));
    bottom: max(1.1rem, env(safe-area-inset-bottom));
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 0.65rem;
  }
  .tb-chat__fab {
    position: relative;
    display: inline-flex;
    align-items: center;
    padding: 0;
    border: 0;
    border-radius: 999px;
    background: linear-gradient(#4db2ff, #1f6bf2);
    color: #fff;
    overflow: visible;
    font: inherit;
    font-weight: 700;
    font-size: 0.92rem;
    cursor: pointer;
    box-shadow: 0 10px 26px rgba(15, 23, 42, 0.22);
    transition: transform 0.15s ease, opacity 0.15s ease;
  }
  .tb-chat__fab span {
    padding-inline-end: 1.15rem;
    color: #fff;
  }
  .tb-chat__logo {
    width: 46px;
    height: 46px;
    border-radius: 999px;
    display: block;
    flex-shrink: 0;
  }
  .tb-chat__badge {
    position: absolute;
    top: -4px;
    inset-inline-end: -4px;
    min-width: 1.25rem;
    height: 1.25rem;
    padding: 0 0.32rem;
    border-radius: 999px;
    background: #ef4444;
    color: #fff;
    font-style: normal;
    font-size: 0.72rem;
    font-weight: 800;
    display: inline-grid;
    place-items: center;
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25);
  }
  .tb-chat__fab:hover {
    transform: translateY(-1px);
  }
  .tb-chat__panel {
    display: flex;
    flex-direction: column;
    width: min(23.5rem, calc(100vw - 2rem));
    max-height: calc(100dvh - 5.75rem);
    background: var(--paper, #fff);
    color: var(--ink, #111827);
    border: 1.5px solid var(--line, #e5e7eb);
    border-radius: var(--r-l, 1.25rem);
    box-shadow: 0 18px 42px rgba(15, 23, 42, 0.2);
    overflow: hidden;
  }
  .tb-chat__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.85rem 1rem;
    background: var(--blue, #2296f3);
    color: #fff;
  }
  .tb-chat__head strong {
    display: block;
    font-size: 0.98rem;
  }
  .tb-chat__status {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.76rem;
    opacity: 0.94;
  }
  .tb-chat__dot {
    width: 0.48rem;
    height: 0.48rem;
    border-radius: 999px;
    background: #fde047;
    display: inline-block;
  }
  .tb-chat__dot.on {
    background: #4ade80;
  }
  .tb-chat__head-actions {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
  }
  .tb-chat__new {
    border: 0;
    background: rgba(255, 255, 255, 0.2);
    color: #fff;
    padding: 0.25rem 0.6rem;
    border-radius: 999px;
    font: inherit;
    font-size: 0.74rem;
    font-weight: 700;
    cursor: pointer;
  }
  .tb-chat__close {
    border: 0;
    background: rgba(255, 255, 255, 0.2);
    color: #fff;
    width: 1.9rem;
    height: 1.9rem;
    border-radius: 999px;
    font-size: 1.25rem;
    line-height: 1;
    cursor: pointer;
  }
  .tb-chat__body {
    padding: 0.95rem 1rem 1rem;
    overflow-y: auto;
  }
  .tb-chat__body form {
    display: grid;
    gap: 0.65rem;
  }
  .tb-chat__body label {
    display: grid;
    gap: 0.25rem;
    font-size: 0.84rem;
    font-weight: 600;
  }
  .tb-chat__messages {
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
    padding: 0.9rem 0.95rem;
    min-height: 14rem;
    max-height: 22rem;
    overflow-y: auto;
    background: #f8fafd;
  }
  .tb-msg {
    display: flex;
    flex-direction: column;
    max-width: 86%;
  }
  .tb-msg--visitor {
    align-self: flex-end;
    align-items: flex-end;
  }
  .tb-msg--agent {
    align-self: flex-start;
    align-items: flex-start;
  }
  .tb-msg__who {
    font-size: 0.72rem;
    font-weight: 700;
    color: var(--muted, #5c6b7a);
    margin-bottom: 0.15rem;
    padding-inline: 0.2rem;
  }
  .tb-msg__bubble {
    padding: 0.58rem 0.82rem;
    border-radius: 1rem;
    font-size: 0.9rem;
    line-height: 1.45;
    white-space: pre-wrap;
    word-break: break-word;
  }
  .tb-msg--visitor .tb-msg__bubble {
    background: #1f6bf2;
    color: #fff;
    border-end-end-radius: 0.25rem;
  }
  .tb-msg--agent .tb-msg__bubble {
    background: #ffffff;
    color: var(--ink, #111827);
    border: 1px solid #e2e8f0;
    border-end-start-radius: 0.25rem;
  }
  .tb-msg__meta {
    margin-top: 0.18rem;
    padding-inline: 0.2rem;
    font-size: 0.68rem;
    color: var(--muted, #64748b);
  }
  .tb-chat__composer {
    display: flex;
    align-items: flex-end;
    gap: 0.5rem;
    padding: 0.65rem 0.75rem;
    border-top: 1px solid var(--line, #e5e7eb);
    background: #fff;
  }
  .tb-chat__input {
    flex: 1;
    resize: none;
    border: 1.5px solid #cbd5e1;
    border-radius: 0.75rem;
    padding: 0.5rem 0.7rem;
    font: inherit;
    font-size: 0.9rem;
    line-height: 1.35;
    color: var(--ink, #111827);
    background: #fff;
  }
  .tb-chat__input:focus {
    outline: none;
    border-color: var(--blue, #2296f3);
  }
  .tb-chat__send {
    flex-shrink: 0;
  }
  .tb-chat__subfoot {
    padding: 0.35rem 0.85rem 0.6rem;
    font-size: 0.78rem;
    background: #fff;
  }
  .tb-chat__foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    margin-top: 0.2rem;
  }
  .tb-chat__notice {
    margin: 0;
    padding: 0.45rem 0.85rem;
    background: #eff6ff;
    color: #1e40af;
    font-size: 0.78rem;
    font-weight: 600;
  }
  .tb-chat__err {
    margin: 0;
    color: #b91c1c;
    font-size: 0.84rem;
    font-weight: 600;
  }
  .tb-chat__err--bar {
    padding: 0.45rem 0.85rem;
    background: #fef2f2;
  }
  @media (max-width: 768px) {
    .tb-chat {
      bottom: calc(max(0.75rem, env(safe-area-inset-bottom)) + 4.5rem);
      inset-inline-end: var(--gutter, 1.15rem);
    }
    .tb-chat__fab span {
      display: none;
    }
    .tb-chat__panel {
      max-height: calc(100dvh - 9.75rem - env(safe-area-inset-bottom));
    }
  }
</style>
