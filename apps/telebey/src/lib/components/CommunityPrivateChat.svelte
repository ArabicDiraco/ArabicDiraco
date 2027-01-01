<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte';
  import { l, t } from '$lib/i18n';
  import StickerPicker from '$lib/components/StickerPicker.svelte';
  import StickerText from '$lib/components/StickerText.svelte';
  import type {
    PrivateConversationSummary,
    PrivateDirectoryPeer,
    PrivateMessageView
  } from '$lib/server/telechainMessaging';

  export let user: { id: string; displayName: string; username: string } | null = null;
  export let initialConversations: PrivateConversationSummary[] = [];
  export let initialDirectory: PrivateDirectoryPeer[] = [];
  export let chainSummary: { status: string; network: string; height: number | null; blocks: number } | null = null;
  export let targetPeer: { id: string; name: string } | null = null;

  let conversations: PrivateConversationSummary[] = initialConversations;
  let directory: PrivateDirectoryPeer[] = initialDirectory;
  let activeConversationId = '';
  let activePeer: { id: string; name: string } | null = null;
  let activeChannelUrl = '';
  let messages: PrivateMessageView[] = [];
  let draft = '';
  let customPeerId = '';
  let sending = false;
  let loadingThread = false;
  let errMsg = '';
  let showNewPicker = false;
  let feedEl: HTMLDivElement | null = null;
  let pollTimer: ReturnType<typeof setInterval> | null = null;

  $: if (targetPeer && user) {
    void openChatWithPeer(targetPeer);
  }

  function initials(name: string): string {
    return (name || 'M').trim().slice(0, 2).toUpperCase();
  }

  function shortRef(ref: string): string {
    const [h, id] = ref.split('/');
    if (!h || !id) return ref;
    return `${h.slice(0, 10)}…${h.slice(-6)}/${id}`;
  }

  function shortTime(iso: string): string {
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime())) return '';
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  async function scrollToBottom() {
    await tick();
    if (feedEl) {
      feedEl.scrollTop = feedEl.scrollHeight;
    }
  }

  async function refreshInbox() {
    if (!user) return;
    try {
      const res = await fetch('/api/telebey/community/private');
      if (!res.ok) return;
      const payload = await res.json();
      conversations = payload.conversations ?? [];
      directory = payload.directory ?? [];
      if (payload.chain) chainSummary = payload.chain;
    } catch {
      /* retry on next poll */
    }
  }

  async function loadConversation(convId: string, silent = false) {
    if (!user || !convId) return;
    if (!silent) loadingThread = true;
    errMsg = '';
    try {
      const res = await fetch(`/api/telebey/community/private/${encodeURIComponent(convId)}`);
      if (!res.ok) {
        if (!silent) errMsg = $t('Could not load private conversation.');
        return;
      }
      const payload = await res.json();
      const prevLen = messages.length;
      activeConversationId = payload.conversation.id;
      activePeer = { id: payload.conversation.peerId, name: payload.conversation.peerName };
      activeChannelUrl = payload.conversation.channelExplorerUrl;
      messages = payload.messages ?? [];
      showNewPicker = false;
      if (!silent || messages.length > prevLen) {
        await scrollToBottom();
      }
    } catch {
      if (!silent) errMsg = $t('Could not reach Telebey server.');
    } finally {
      if (!silent) loadingThread = false;
    }
  }

  export async function openChatWithPeer(peer: { id: string; name: string }) {
    if (!user || !peer?.id) return;
    errMsg = '';
    showNewPicker = false;
    const existing = conversations.find((c) => c.peerId === peer.id);
    if (existing) {
      await loadConversation(existing.id);
      return;
    }
    activeConversationId = '';
    activePeer = { id: peer.id, name: peer.name || peer.id };
    activeChannelUrl = '';
    messages = [];
  }

  async function startCustomPeer() {
    const clean = customPeerId.trim();
    if (!clean) return;
    await openChatWithPeer({ id: clean, name: clean });
    customPeerId = '';
  }

  async function sendMessage() {
    if (!user || !activePeer || !draft.trim() || sending) return;
    errMsg = '';
    sending = true;
    const content = draft.trim();
    try {
      const res = await fetch('/api/telebey/community/private', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          recipientId: activePeer.id,
          recipientName: activePeer.name,
          content
        })
      });
      const body = await res.json();
      if (!res.ok) {
        errMsg = body?.error || $t('Could not send encrypted message.');
        return;
      }
      draft = '';
      activeConversationId = body.conversation.id;
      activeChannelUrl = body.conversation.channelExplorerUrl;
      messages = [...messages, body.message];
      await scrollToBottom();
      await refreshInbox();
    } catch {
      errMsg = $t('Could not reach TeleChain network.');
    } finally {
      sending = false;
    }
  }

  const withCode = (text: string, code: string) => `${text}${text && !/\s$/.test(text) ? ' ' : ''}${code} `;

  onMount(() => {
    if (user) {
      void refreshInbox().then(() => {
        if (!activePeer && !activeConversationId && conversations.length > 0) {
          void loadConversation(conversations[0].id);
        }
      });
      pollTimer = setInterval(() => {
        void refreshInbox();
        if (activeConversationId) void loadConversation(activeConversationId, true);
      }, 4500);
    }
  });

  onDestroy(() => {
    if (pollTimer) clearInterval(pollTimer);
  });
</script>

{#if !user}
  <div class="pm-gate">
    <div class="pm-lock-badge" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <rect x="4" y="11" width="16" height="10" rx="2" />
        <path d="M8 11V7a4 4 0 0 1 8 0v4" />
      </svg>
    </div>
    <h3>{$t('Private encrypted messaging on TeleChain')}</h3>
    <p>
      {$t('Sign in with AUTHENTIC to message other Telebey members privately. Messages are encrypted with AES-256-GCM and only their cryptographic digest is recorded on the TeleChain Explorer.')}
    </p>
    <div class="pm-gate-actions">
      <a href={$l('/login?next=/community')} class="btn btn--ink btn--small">{$t('Sign in')}</a>
      <a href="/explorer" class="btn btn--soft btn--small">{$t('Open TeleChain Explorer')}</a>
    </div>
  </div>
{:else}
  <div class="pm-shell">
    <!-- Left Column: Conversations & Peer Directory -->
    <aside class="pm-list-col">
      <div class="pm-list-head">
        <div>
          <strong>{$t('Private chats')}</strong>
          {#if chainSummary}
            <span class="pm-chain-mini">
              <span class="pm-dot" aria-hidden="true"></span>
              TeleChain #{chainSummary.height ?? 0}
            </span>
          {/if}
        </div>
        <button type="button" class="pm-new-btn" on:click={() => (showNewPicker = !showNewPicker)}>
          {showNewPicker ? $t('Close') : `+ ${$t('New')}`}
        </button>
      </div>

      {#if showNewPicker}
        <div class="pm-picker">
          <div class="pm-picker-label">{$t('Start private chat with a member')}</div>
          {#if directory.length > 0}
            <div class="pm-dir-list">
              {#each directory as peer (peer.id)}
                <button type="button" class="pm-dir-row" on:click={() => openChatWithPeer(peer)}>
                  <span class="pm-av pm-av--sm">{initials(peer.name)}</span>
                  <span class="pm-dir-name">{peer.name}</span>
                  <span class="pm-dir-act">{$t('Chat')} →</span>
                </button>
              {/each}
            </div>
          {:else}
            <p class="pm-empty-hint">{$t('No other community members listed yet. Enter a member ID below.')}</p>
          {/if}

          <form class="pm-custom-form" on:submit|preventDefault={startCustomPeer}>
            <input
              type="text"
              class="input pm-custom-input"
              bind:value={customPeerId}
              placeholder={$t('Or enter member ID…')}
              maxlength="120"
            />
            <button type="submit" class="btn btn--ink btn--small" disabled={!customPeerId.trim()}>
              {$t('Start')}
            </button>
          </form>
        </div>
      {/if}

      <div class="pm-conv-list">
        {#each conversations as conv (conv.id)}
          <button
            type="button"
            class="pm-conv-item"
            class:active={activeConversationId === conv.id}
            on:click={() => loadConversation(conv.id)}
          >
            <span class="pm-av">{initials(conv.peerName)}</span>
            <div class="pm-conv-meta">
              <div class="pm-conv-top">
                <strong>{conv.peerName}</strong>
                <small>{shortTime(conv.lastMessageAt)}</small>
              </div>
              <div class="pm-conv-sub">
                <span>{conv.messageCount} {$t('encrypted')}</span>
                {#if conv.lastChainStatus}
                  <span class="pm-status-tag" data-ok={conv.lastChainStatus === 'confirmed'}>
                    {conv.lastChainStatus}
                  </span>
                {/if}
              </div>
            </div>
          </button>
        {:else}
          <div class="pm-empty-list">
            <p>{$t('No private conversations yet.')}</p>
            <button type="button" class="btn btn--soft btn--small" on:click={() => (showNewPicker = true)}>
              {$t('Start first private chat')}
            </button>
          </div>
        {/each}
      </div>
    </aside>

    <!-- Right Column: Active Encrypted Thread -->
    <div class="pm-chat-col">
      {#if activePeer}
        <div class="pm-chat-head">
          <div class="pm-chat-peer">
            <span class="pm-av">{initials(activePeer.name)}</span>
            <div>
              <strong>{activePeer.name}</strong>
              <span class="pm-e2e-sub">AES-256-GCM · TeleChain X11 private network</span>
            </div>
          </div>

          <div class="pm-chat-links">
            {#if activeChannelUrl}
              <a href={activeChannelUrl} target="_blank" rel="noopener noreferrer" class="pm-explorer-link">
                {$t('Channel on Explorer')} ↗
              </a>
            {:else}
              <a href="/explorer" target="_blank" rel="noopener noreferrer" class="pm-explorer-link">
                TeleChain Explorer ↗
              </a>
            {/if}
          </div>
        </div>

        {#if errMsg}
          <div class="alert alert--err pm-alert" role="alert">{errMsg}</div>
        {/if}

        <div class="pm-messages" bind:this={feedEl}>
          {#if loadingThread}
            <div class="pm-loading">{$t('Decrypting private messages…')}</div>
          {:else if messages.length === 0}
            <div class="pm-thread-empty">
              <p>
                {$t('Messages with {name} are encrypted before delivery. Only a cryptographic hash is committed to TeleChain—never your text.', { name: activePeer.name })}
              </p>
            </div>
          {:else}
            {#each messages as msg (msg.id)}
              <div class="pm-bubble-wrap" class:mine={msg.mine}>
                <div class="pm-bubble" class:mine={msg.mine}>
                  <div class="pm-bubble-text">
                    <StickerText text={msg.plaintext} />
                  </div>
                  <div class="pm-bubble-foot">
                    <span>{shortTime(msg.createdAt)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{msg.size} B</span>
                    <span aria-hidden="true">·</span>
                    <span class="pm-chain-state" data-ok={msg.chainStatus === 'confirmed'}>
                      {#if msg.chainStatus === 'confirmed'}
                        Confirmed{#if msg.blockHeight !== null} · Block #{msg.blockHeight}{/if}
                      {:else}
                        Sealing on TeleChain…
                      {/if}
                    </span>
                  </div>
                  <div class="pm-proof-row">
                    <a
                      href={msg.explorerUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      class="pm-tx-link"
                      title="Inspect cryptographic digest on TeleChain Explorer (content is never viewable)"
                    >
                      <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                        <rect x="3" y="7" width="10" height="7" rx="1.5" />
                        <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
                      </svg>
                      <span>{shortRef(msg.chainRef)}</span>
                      <span aria-hidden="true">↗</span>
                    </a>
                    {#if msg.integrityVerified}
                      <span class="pm-verified" title="Local ciphertext SHA-256 matches on-chain digest">
                        Digest verified
                      </span>
                    {/if}
                  </div>
                </div>
              </div>
            {/each}
          {/if}
        </div>

        <form class="pm-compose" on:submit|preventDefault={sendMessage}>
          <input
            type="text"
            class="input pm-input"
            maxlength="4000"
            bind:value={draft}
            placeholder={$t('Write a private encrypted message to {name}…', { name: activePeer.name })}
            disabled={sending}
          />
          <StickerPicker onPick={(code) => (draft = withCode(draft, code))} />
          <button type="submit" class="btn btn--ink btn--small" disabled={sending || !draft.trim()}>
            {sending ? $t('Sealing…') : $t('Send')}
          </button>
        </form>
      {:else}
        <div class="pm-placeholder">
          <div class="pm-lock-badge" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="4" y="11" width="16" height="10" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
          </div>
          <h3>{$t('Select a member to chat privately')}</h3>
          <p>
            {$t('Every private message is encrypted with AES-256-GCM and anchored to the TeleChain X11 blockchain as a zero-content digest.')}
          </p>
          <button type="button" class="btn btn--ink btn--small" on:click={() => (showNewPicker = true)}>
            {$t('Start private chat')}
          </button>
        </div>
      {/if}
    </div>
  </div>
{/if}

<style>
  .pm-gate,
  .pm-placeholder {
    padding: clamp(2rem, 4vw, 3rem) 1.5rem;
    border-radius: var(--r-m);
    background: #f8fafd;
    display: grid;
    justify-items: center;
    text-align: center;
    gap: 0.75rem;
  }

  .pm-gate p,
  .pm-placeholder p {
    max-width: 30rem;
    color: var(--muted);
    font-size: 0.96rem;
  }

  .pm-gate-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.6rem;
    margin-top: 0.35rem;
  }

  .pm-lock-badge {
    width: 44px;
    height: 44px;
    border-radius: 999px;
    background: var(--pale);
    color: var(--deep);
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .pm-shell {
    display: grid;
    grid-template-columns: 16.5rem minmax(0, 1fr);
    gap: 1rem;
    min-height: 31rem;
  }

  .pm-list-col {
    background: #f8fafd;
    border-radius: var(--r-m);
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .pm-list-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.95rem 1rem;
  }

  .pm-list-head strong {
    display: block;
    color: var(--ink);
    font-size: 0.98rem;
  }

  .pm-chain-mini {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.78rem;
    color: var(--ok);
    font-weight: 700;
  }

  .pm-dot {
    width: 7px;
    height: 7px;
    border-radius: 999px;
    background: #16a34a;
  }

  .pm-new-btn {
    padding: 0.35rem 0.75rem;
    border: 0;
    border-radius: 999px;
    background: var(--ink);
    color: #ffffff;
    font-size: 0.8rem;
    font-weight: 700;
  }

  .pm-picker {
    padding: 0 0.85rem 0.9rem;
    display: grid;
    gap: 0.6rem;
  }

  .pm-picker-label {
    font-size: 0.78rem;
    font-weight: 700;
    color: var(--muted);
  }

  .pm-dir-list {
    display: grid;
    gap: 0.3rem;
    max-height: 11rem;
    overflow-y: auto;
  }

  .pm-dir-row {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    padding: 0.45rem 0.6rem;
    border: 0;
    border-radius: 10px;
    background: #ffffff;
    text-align: start;
  }

  .pm-dir-row:hover {
    background: var(--pale);
  }

  .pm-dir-name {
    flex: 1;
    font-weight: 600;
    font-size: 0.88rem;
    color: var(--ink);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .pm-dir-act {
    font-size: 0.78rem;
    font-weight: 700;
    color: var(--deep);
  }

  .pm-custom-form {
    display: flex;
    gap: 0.4rem;
  }

  .pm-custom-input {
    min-height: 2.3rem !important;
    padding: 0.35rem 0.65rem !important;
    font-size: 0.86rem !important;
    border-color: #d8e1ee !important;
  }

  .pm-empty-hint {
    font-size: 0.84rem;
    color: var(--muted);
  }

  .pm-conv-list {
    flex: 1;
    overflow-y: auto;
    padding: 0 0.55rem 0.65rem;
    display: grid;
    gap: 0.3rem;
    align-content: start;
  }

  .pm-conv-item {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    width: 100%;
    padding: 0.65rem 0.7rem;
    border: 0;
    border-radius: 11px;
    background: transparent;
    text-align: start;
    transition: background-color 120ms ease;
  }

  .pm-conv-item:hover {
    background: #eef4fc;
  }

  .pm-conv-item.active {
    background: #ffffff;
  }

  .pm-av {
    flex: none;
    width: 36px;
    height: 36px;
    border-radius: 999px;
    background: var(--pale);
    color: var(--ink);
    font-weight: 800;
    font-size: 0.82rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .pm-av--sm {
    width: 28px;
    height: 28px;
    font-size: 0.72rem;
  }

  .pm-conv-meta {
    flex: 1;
    min-width: 0;
    display: grid;
    gap: 0.15rem;
  }

  .pm-conv-top {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.4rem;
  }

  .pm-conv-top strong {
    font-size: 0.9rem;
    color: var(--ink);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .pm-conv-top small {
    font-size: 0.74rem;
    color: var(--muted);
  }

  .pm-conv-sub {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.4rem;
    font-size: 0.78rem;
    color: var(--muted);
  }

  .pm-status-tag {
    font-weight: 700;
    text-transform: capitalize;
    color: #9a5b00;
  }

  .pm-status-tag[data-ok='true'] {
    color: var(--ok);
  }

  .pm-empty-list {
    padding: 1.5rem 0.75rem;
    text-align: center;
    display: grid;
    justify-items: center;
    gap: 0.65rem;
    color: var(--muted);
    font-size: 0.88rem;
  }

  .pm-chat-col {
    background: #f8fafd;
    border-radius: var(--r-m);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    min-height: 31rem;
  }

  .pm-chat-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.9rem 1.15rem;
    background: #ffffff;
  }

  .pm-chat-peer {
    display: flex;
    align-items: center;
    gap: 0.7rem;
  }

  .pm-chat-peer strong {
    display: block;
    color: var(--ink);
    font-size: 0.98rem;
  }

  .pm-e2e-sub {
    display: block;
    font-size: 0.8rem;
    color: var(--ok);
    font-weight: 600;
  }

  .pm-explorer-link {
    display: inline-flex;
    align-items: center;
    padding: 0.35rem 0.75rem;
    border-radius: 999px;
    background: var(--pale);
    color: var(--deep);
    font-size: 0.82rem;
    font-weight: 700;
  }

  .pm-explorer-link:hover {
    background: #d7ebfd;
  }

  .pm-alert {
    margin: 0.75rem 1rem 0;
  }

  .pm-messages {
    flex: 1;
    overflow-y: auto;
    padding: 1.1rem;
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
    max-height: 26rem;
  }

  .pm-loading,
  .pm-thread-empty {
    margin: auto;
    text-align: center;
    max-width: 24rem;
    font-size: 0.9rem;
    color: var(--muted);
    padding: 1.5rem 0.75rem;
  }

  .pm-bubble-wrap {
    display: flex;
    justify-content: flex-start;
  }

  .pm-bubble-wrap.mine {
    justify-content: flex-end;
  }

  .pm-bubble {
    max-width: min(86%, 29rem);
    padding: 0.8rem 0.95rem;
    border-radius: 14px;
    background: #ffffff;
    color: var(--ink);
    display: grid;
    gap: 0.35rem;
  }

  .pm-bubble.mine {
    background: #eaf4fe;
  }

  .pm-bubble-text {
    font-size: 0.96rem;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }

  .pm-bubble-foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.32rem;
    font-size: 0.75rem;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }

  .pm-chain-state {
    font-weight: 700;
    color: #9a5b00;
  }

  .pm-chain-state[data-ok='true'] {
    color: var(--ok);
  }

  .pm-proof-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.45rem;
    padding-top: 0.25rem;
  }

  .pm-tx-link {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 0.74rem;
    font-weight: 600;
    color: var(--deep);
  }

  .pm-tx-link:hover {
    text-decoration: underline;
  }

  .pm-verified {
    font-size: 0.72rem;
    font-weight: 700;
    color: var(--ok);
  }

  .pm-compose {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.85rem 1rem;
    background: #ffffff;
  }

  .pm-input {
    flex: 1;
    min-width: 0;
    min-height: 2.65rem !important;
    border-color: #dce4ef !important;
    font-size: 0.94rem !important;
  }

  @media (max-width: 820px) {
    .pm-shell {
      grid-template-columns: 1fr;
    }
    .pm-list-col {
      max-height: 16rem;
    }
  }
</style>
