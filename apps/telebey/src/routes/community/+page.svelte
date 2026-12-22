<script lang="ts">
  import type { PageData } from './$types';

  export let data: PageData;

  const TOPIC_OPTIONS = ['General', 'eSIM Setup', '5G Plans', 'HomeNet', 'Travel', 'Support'];

  let posts = data.posts;
  let topics = data.topics;
  let sortBy: 'latest' | 'trending' = 'latest';
  let activeTopic = 'All';
  let draft = '';
  let selectedTopic = 'General';
  let replyDrafts: Record<string, string> = {};
  let busy = false;
  let errMsg = '';

  $: visible = posts
    .filter((p) => activeTopic === 'All' || p.topic === activeTopic)
    .sort((a, b) =>
      sortBy === 'trending'
        ? b.likes - a.likes || b.createdAt.localeCompare(a.createdAt)
        : b.createdAt.localeCompare(a.createdAt)
    );

  function fmtTime(iso: string): string {
    const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    if (diffSec < 60) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return new Date(iso).toLocaleDateString();
  }

  async function refresh() {
    const res = await fetch('/api/telebey/community');
    if (res.ok) {
      const payload = await res.json();
      posts = payload.posts;
      topics = payload.topics;
    }
  }

  async function publishPost() {
    if (!data.user || !draft.trim() || busy) return;
    errMsg = '';
    busy = true;
    try {
      const res = await fetch('/api/telebey/community', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ content: draft.trim(), topic: selectedTopic })
      });
      const body = await res.json();
      if (!res.ok) {
        errMsg = body?.error || 'Could not publish post.';
      } else {
        draft = '';
        await refresh();
      }
    } catch {
      errMsg = 'Could not reach Telebey server.';
    } finally {
      busy = false;
    }
  }

  async function toggleLike(postId: string) {
    if (!data.user) {
      errMsg = 'Sign in with AUTHENTIC to like discussions.';
      return;
    }
    errMsg = '';
    const res = await fetch(`/api/telebey/community/${postId}/like`, { method: 'POST' });
    if (res.ok) {
      const { likes, likedByMe } = await res.json();
      posts = posts.map((p) => (p.id === postId ? { ...p, likes, likedByMe } : p));
    }
  }

  async function addReply(postId: string) {
    const text = (replyDrafts[postId] || '').trim();
    if (!data.user || !text) return;
    errMsg = '';
    const res = await fetch(`/api/telebey/community/${postId}/replies`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ content: text })
    });
    const body = await res.json();
    if (!res.ok) {
      errMsg = body?.error || 'Could not send reply.';
      return;
    }
    replyDrafts = { ...replyDrafts, [postId]: '' };
    await refresh();
  }

  async function removePost(postId: string) {
    errMsg = '';
    const res = await fetch(`/api/telebey/community/${postId}`, { method: 'DELETE' });
    if (res.ok) {
      await refresh();
    } else {
      const body = await res.json().catch(() => null);
      errMsg = body?.error || 'Could not delete post.';
    }
  }
</script>

<svelte:head>
  <title>Community | Telebey</title>
</svelte:head>

<section class="comm-hero">
  <div class="tb-container">
    <div class="crumb"><a href="/">Telebey</a> / <span>Community</span></div>
    <h1>Connect &amp; <span class="accent">Collaborate</span></h1>
    <p>Ask how other people set up a Telebey line, compare home internet with mobile data, and share what worked on your phone.</p>
  </div>
</section>

<section class="comm-body">
  <div class="tb-container comm-grid">
    <div class="comm-feed">
      {#if errMsg}
        <div class="err-banner" role="alert">{errMsg}</div>
      {/if}

      {#if data.user}
        <form class="ad-card composer" on:submit|preventDefault={publishPost}>
          <textarea bind:value={draft} rows="3" maxlength="2000" placeholder="Start a discussion as {data.user.displayName}..."></textarea>
          <div class="composer-foot">
            <select bind:value={selectedTopic} aria-label="Topic">
              {#each TOPIC_OPTIONS as t}
                <option value={t}>{t}</option>
              {/each}
            </select>
            <button type="submit" class="btn-dark" disabled={busy || !draft.trim()}>
              {busy ? 'Publishing...' : 'Publish Post'}
            </button>
          </div>
        </form>
      {:else}
        <div class="ad-card gate">
          <h3>Join the discussion</h3>
          <p>Sign in with AUTHENTIC to publish posts, like, and reply to Telebey member discussions.</p>
          <a href="/login?next=/community" class="btn-dark">Sign in with AUTHENTIC</a>
        </div>
      {/if}

      <div class="sort-bar">
        <div class="sort-tabs">
          <button type="button" class:active={sortBy === 'latest'} on:click={() => (sortBy = 'latest')}>Latest</button>
          <button type="button" class:active={sortBy === 'trending'} on:click={() => (sortBy = 'trending')}>Most Liked</button>
        </div>
        {#if activeTopic !== 'All'}
          <button type="button" class="clear-topic" on:click={() => (activeTopic = 'All')}>
            Topic: {activeTopic} ×
          </button>
        {/if}
      </div>

      {#if visible.length === 0}
        <div class="ad-card empty-feed">
          <h3>No discussions yet</h3>
          <p>
            {data.user
              ? 'Be the first Telebey member to post a question, speed test, or eSIM tip above.'
              : 'Sign in with AUTHENTIC to start the first member discussion.'}
          </p>
        </div>
      {:else}
        {#each visible as post (post.id)}
          <article class="ad-card post-card">
            <div class="post-head">
              <strong>{post.authorName}</strong>
              {#if post.authorUsername}
                <span class="handle">@{post.authorUsername}</span>
              {/if}
              <span class="role">{post.role}</span>
              <span class="topic-badge">{post.topic}</span>
              <span class="time">{fmtTime(post.createdAt)}</span>
              {#if data.user && data.user.id === post.userId}
                <button type="button" class="del-post" on:click={() => removePost(post.id)}>Delete</button>
              {/if}
            </div>
            <p class="post-body">{post.content}</p>
            <div class="post-actions">
              <button type="button" class:liked={post.likedByMe} on:click={() => toggleLike(post.id)}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill={post.likedByMe ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <path d="M7 10v12" />
                  <path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" />
                </svg>
                <span>{post.likes}</span>
              </button>
              <span class="reply-count">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
                </svg>
                <span>{post.replies.length}</span>
              </span>
            </div>

            {#if post.replies.length > 0}
              <div class="replies">
                {#each post.replies as r (r.id)}
                  <div class="reply">
                    <div class="reply-head">
                      <strong>{r.authorName}</strong>
                      {#if r.authorUsername}<span class="handle">@{r.authorUsername}</span>{/if}
                      <span class="time">{fmtTime(r.createdAt)}</span>
                    </div>
                    <p>{r.content}</p>
                  </div>
                {/each}
              </div>
            {/if}

            {#if data.user}
              <form class="reply-form" on:submit|preventDefault={() => addReply(post.id)}>
                <input
                  type="text"
                  maxlength="1000"
                  placeholder="Write a reply..."
                  value={replyDrafts[post.id] || ''}
                  on:input={(e) => (replyDrafts = { ...replyDrafts, [post.id]: e.currentTarget.value })}
                />
                <button type="submit">Send</button>
              </form>
            {/if}
          </article>
        {/each}
      {/if}
    </div>

    <aside class="comm-side">
      <div class="ad-card side-card">
        <h3>About Community</h3>
        <p>
          Real member discussions backed by AUTHENTIC identity. Currently {posts.length}
          {posts.length === 1 ? 'discussion' : 'discussions'} posted by Telebey users.
        </p>
      </div>
      <div class="ad-card side-card">
        <h3>Active Topics</h3>
        {#if topics.length === 0}
          <p>Topics will appear here as members publish posts.</p>
        {:else}
          <div class="tags">
            <button type="button" class="tag" class:active={activeTopic === 'All'} on:click={() => (activeTopic = 'All')}>
              All ({posts.length})
            </button>
            {#each topics as t}
              <button type="button" class="tag" class:active={activeTopic === t.name} on:click={() => (activeTopic = t.name)}>
                {t.name} ({t.count})
              </button>
            {/each}
          </div>
        {/if}
      </div>
      <div class="ad-card side-card links">
        <h3>Official Support</h3>
        <a href="/plans">Mobile Plans</a>
        <a href="/shop">Telebey Store</a>
        <a href="/activate">Activate eSIM</a>
        <a href="/mail">Contact Support</a>
      </div>
    </aside>
  </div>
</section>

<style>
  .comm-hero {
    padding: 3.5rem 0;
    background: #f8fbff;
    border-bottom: 1px solid var(--ad-line);
  }

  .crumb {
    font-size: 0.85rem;
    color: var(--ad-muted);
    margin-bottom: 1rem;
  }

  .crumb a:hover {
    text-decoration: underline;
  }

  .comm-hero h1 {
    font-size: clamp(2.1rem, 4.5vw, 3.3rem);
    margin-bottom: 0.75rem;
  }

  .accent {
    color: #00aeff;
  }

  .comm-hero p {
    margin: 0;
    max-width: 38rem;
    color: var(--ad-muted);
    font-size: 1.05rem;
    line-height: 1.6;
  }

  .comm-body {
    padding: 2.75rem 0 5rem;
  }

  .comm-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 300px;
    gap: 2rem;
  }

  .comm-feed {
    display: grid;
    gap: 1.25rem;
    align-content: start;
  }

  .err-banner {
    padding: 0.85rem 1rem;
    border-radius: 12px;
    background: #fef2f2;
    color: #b91c1c;
    font-size: 0.88rem;
  }

  .composer,
  .gate,
  .post-card,
  .side-card,
  .empty-feed {
    padding: 1.5rem;
  }

  .empty-feed {
    text-align: center;
  }

  .empty-feed p {
    margin: 0.5rem 0 0;
    color: var(--ad-muted);
  }

  .composer textarea {
    width: 100%;
    padding: 0.9rem 1rem;
    border-radius: 12px;
    border: 1px solid var(--ad-line);
    background: var(--ad-fill);
    font: inherit;
    resize: vertical;
  }

  .composer-foot {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.75rem;
    margin-top: 0.85rem;
  }

  .composer-foot select {
    padding: 0.55rem 0.9rem;
    border-radius: 999px;
    border: 1px solid var(--ad-line);
    background: var(--ad-fill);
    font: inherit;
    font-size: 0.86rem;
    font-weight: 600;
  }

  .gate {
    text-align: center;
  }

  .gate p {
    color: var(--ad-muted);
    margin: 0.5rem auto 1.25rem;
    max-width: 28rem;
  }

  .btn-dark {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0.65rem 1.35rem;
    border: 0;
    border-radius: 999px;
    background: var(--ad-ink);
    color: #ffffff;
    font-weight: 600;
    font-size: 0.9rem;
    cursor: pointer;
  }

  .btn-dark:disabled {
    opacity: 0.55;
    cursor: default;
  }

  .sort-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-bottom: 1px solid var(--ad-line);
  }

  .sort-tabs {
    display: flex;
    gap: 1.25rem;
  }

  .sort-tabs button {
    padding: 0.6rem 0;
    border: 0;
    border-bottom: 2px solid transparent;
    background: none;
    font-weight: 600;
    color: var(--ad-muted);
    cursor: pointer;
  }

  .sort-tabs button.active {
    color: #00aeff;
    border-bottom-color: #00aeff;
  }

  .clear-topic {
    border: 0;
    border-radius: 999px;
    background: #e5f7ff;
    color: #008bcc;
    padding: 0.25rem 0.7rem;
    font-size: 0.78rem;
    font-weight: 700;
    cursor: pointer;
  }

  .post-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 0.75rem;
  }

  .handle {
    font-size: 0.82rem;
    color: var(--ad-muted);
  }

  .role,
  .topic-badge {
    font-size: 0.7rem;
    font-weight: 700;
    text-transform: uppercase;
    padding: 0.15rem 0.5rem;
    border-radius: 6px;
    background: var(--ad-fill);
    color: #008bcc;
  }

  .topic-badge {
    color: var(--ad-ink);
  }

  .time {
    font-size: 0.8rem;
    color: var(--ad-muted);
  }

  .del-post {
    margin-left: auto;
    border: 0;
    background: none;
    color: #b91c1c;
    font-size: 0.78rem;
    font-weight: 600;
    cursor: pointer;
  }

  .post-body {
    margin: 0 0 1rem;
    line-height: 1.6;
    white-space: pre-wrap;
  }

  .post-actions {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding-top: 0.85rem;
    border-top: 1px solid var(--ad-line);
    font-size: 0.88rem;
    color: var(--ad-muted);
  }

  .post-actions button,
  .reply-count {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
  }

  .post-actions button {
    padding: 0.35rem 0.8rem;
    border: 0;
    border-radius: 999px;
    background: var(--ad-fill);
    color: var(--ad-ink);
    cursor: pointer;
    font-weight: 600;
  }

  .post-actions button.liked {
    background: #e5f7ff;
    color: #008bcc;
  }

  .replies {
    margin-top: 1rem;
    padding-top: 0.85rem;
    border-top: 1px solid var(--ad-line);
    display: grid;
    gap: 0.75rem;
  }

  .reply {
    background: var(--ad-fill);
    padding: 0.75rem 1rem;
    border-radius: 12px;
    font-size: 0.88rem;
  }

  .reply-head {
    display: flex;
    align-items: center;
    gap: 0.45rem;
  }

  .reply p {
    margin: 0.35rem 0 0;
    white-space: pre-wrap;
  }

  .reply-form {
    display: flex;
    gap: 0.5rem;
    margin-top: 0.85rem;
  }

  .reply-form input {
    flex: 1;
    padding: 0.55rem 0.85rem;
    border-radius: 999px;
    border: 1px solid var(--ad-line);
    background: var(--ad-fill);
    font-size: 0.88rem;
  }

  .reply-form button {
    padding: 0.55rem 1rem;
    border: 0;
    border-radius: 999px;
    background: var(--ad-ink);
    color: #ffffff;
    font-size: 0.82rem;
    font-weight: 600;
    cursor: pointer;
  }

  .comm-side {
    display: grid;
    gap: 1.25rem;
    align-content: start;
  }

  .side-card h3 {
    font-size: 1rem;
    margin-bottom: 0.65rem;
  }

  .side-card p {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.55;
    color: var(--ad-muted);
  }

  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem;
  }

  .tag {
    border: 0;
    padding: 0.35rem 0.7rem;
    border-radius: 999px;
    background: var(--ad-fill);
    color: var(--ad-ink);
    font-size: 0.8rem;
    font-weight: 600;
    cursor: pointer;
  }

  .tag.active {
    background: #00aeff;
    color: #ffffff;
  }

  .links {
    display: grid;
    gap: 0.55rem;
  }

  .links a {
    font-size: 0.9rem;
    font-weight: 600;
    color: #008bcc;
  }

  @media (max-width: 900px) {
    .comm-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
