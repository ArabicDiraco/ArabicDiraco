<script lang="ts">
  import { invalidateAll } from '$app/navigation';
  import type { PageData } from './$types';
  import { connectWalletConnect } from '$lib/walletAuth';

  export let data: PageData;

  let walletBusy = false;

  async function handleConnect() {
    if (walletBusy) return;
    walletBusy = true;
    try {
      const addr = await connectWalletConnect();
      if (addr) await invalidateAll();
    } catch {
      // ignore cancellation
    } finally {
      walletBusy = false;
    }
  }

  let likes = data.post.likes;
  let comments = data.post.comments;
  let replyText = '';
  let sending = false;
  let replyError = '';

  async function likePost() {
    const res = await fetch(`/api/crypterchat/community/${data.post.slug}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'like' })
    });
    if (res.ok) {
      const body = await res.json();
      likes = body.likes;
    }
  }

  async function submitReply() {
    replyError = '';
    if (replyText.trim().length < 2) return;
    sending = true;
    try {
      const res = await fetch(`/api/crypterchat/community/${data.post.slug}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'comment', body: replyText })
      });
      const body = await res.json();
      if (!res.ok) {
        replyError = body.error || 'Could not post reply.';
        return;
      }
      comments = [...comments, body.comment];
      replyText = '';
    } catch {
      replyError = 'Network error while posting reply.';
    } finally {
      sending = false;
    }
  }
</script>

<svelte:head>
  <title>{data.post.title} | CrypterChat Community</title>
</svelte:head>

<div class="community-page">
  <div class="container">
    <div style="margin-bottom: 18px; font-size: 13.5px;">
      <a href="/community" style="color: #1a73e8; font-weight: 600;">Community</a>
      <span class="cc-muted"> / {data.post.title}</span>
    </div>

    <div style="display: grid; grid-template-columns: minmax(0, 1fr) 290px; gap: 28px; align-items: start;" class="cc-comm-detail">
      <div>
        <article class="dash-panel" style="padding: 32px;">
          <div style="display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 12px;">
            {#each data.post.tags as tag}
              <a href={`/community?tag=${tag}`} class="tag-chip">#{tag}</a>
            {/each}
          </div>

          <h1 style="font-size: clamp(1.75rem, 3vw, 2.3rem); font-weight: 800; line-height: 1.2; margin-bottom: 14px;">
            {data.post.title}
          </h1>

          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; padding-bottom: 18px; margin-bottom: 22px; border-bottom: 1px solid var(--line); font-size: 13.5px;">
            <div>
              <strong>{data.post.authorName}</strong>
              <span class="cc-muted"> {data.post.authorHandle} · {data.post.date}</span>
            </div>
            <div style="display: flex; align-items: center; gap: 12px;">
              <span class="cc-muted">{data.post.views} views</span>
              <button type="button" class="cc-btn cc-btn--soft" style="padding: 6px 14px; font-size: 13px;" on:click={likePost}>
                ♥ {likes}
              </button>
            </div>
          </div>

          <div class="cc-prose">
            {@html data.html}
          </div>
        </article>

        <!-- Comments -->
        <section class="dash-panel" style="padding: 26px;">
          <h2 style="font-size: 18px; font-weight: 700; margin-bottom: 16px;">
            Replies ({comments.length})
          </h2>

          <div style="display: grid; gap: 12px; margin-bottom: 22px;">
            {#each comments as c}
              <div style="padding: 14px 16px; border-radius: 10px; border: 1px solid var(--line);">
                <div style="font-size: 13px; margin-bottom: 6px;">
                  <strong>{c.authorName}</strong>
                  <span class="cc-muted"> {c.authorHandle} · {c.date}</span>
                </div>
                <p style="font-size: 14px; line-height: 1.6; white-space: pre-wrap;">{c.body}</p>
              </div>
            {:else}
              <p class="cc-muted" style="font-size: 14px;">No replies yet. Be the first to share your thoughts.</p>
            {/each}
          </div>

          {#if data.user}
            {#if replyError}
              <p style="color: var(--danger); font-size: 13px; margin-bottom: 8px;">{replyError}</p>
            {/if}
            <textarea
              class="cc-textarea"
              rows="3"
              placeholder="Add a technical reply..."
              bind:value={replyText}
            ></textarea>
            <div style="margin-top: 10px;">
              <button type="button" class="btn btn-primary" disabled={sending} on:click={submitReply}>
                {sending ? 'Posting...' : 'Post Reply'}
              </button>
            </div>
          {:else}
            <button type="button" class="btn btn-primary" disabled={walletBusy} on:click={handleConnect}>
              {walletBusy ? 'Opening WalletConnect…' : 'Connect Wallet to Reply'}
            </button>
          {/if}
        </section>
      </div>

      <aside style="display: grid; gap: 16px;">
        {#if data.toc.length > 0}
          <div class="dash-panel" style="margin: 0;">
            <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #64748b; margin-bottom: 10px;">
              Table of contents
            </div>
            <div style="display: grid; gap: 6px; font-size: 13.5px;">
              {#each data.toc as h}
                <a href={`#${h.id}`} style="color: #1a73e8;">{h.text}</a>
              {/each}
            </div>
          </div>
        {/if}

        <div class="dash-panel" style="margin: 0;">
          <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #64748b; margin-bottom: 10px;">
            Related discussions
          </div>
          <div style="display: grid; gap: 10px;">
            {#each data.related as r}
              <a href={`/community/posts/${r.slug}`} style="font-size: 13.5px; font-weight: 600; line-height: 1.4;">
                {r.title}
              </a>
            {/each}
          </div>
        </div>
      </aside>
    </div>
  </div>
</div>

<style>
  @media (max-width: 900px) {
    .cc-comm-detail {
      grid-template-columns: 1fr !important;
    }
  }
</style>
