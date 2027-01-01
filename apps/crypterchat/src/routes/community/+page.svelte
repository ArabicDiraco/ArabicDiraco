<script lang="ts">
  import { goto, invalidateAll } from '$app/navigation';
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

  let posts = data.posts;
  let search = data.initialQ;
  let selectedTag = data.initialTag;
  let sortBy: 'latest' | 'popular' | 'comments' = data.initialSort;

  let composeOpen = false;
  let newTitle = '';
  let newTag = 'protocols';
  let newBody = '';
  let submitting = false;
  let formError = '';

  $: filtered = posts
    .filter((p) => {
      if (selectedTag !== 'all' && !p.tags.includes(selectedTag)) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          p.title.toLowerCase().includes(q) ||
          p.excerpt.toLowerCase().includes(q) ||
          p.authorName.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q))
        );
      }
      return true;
    })
    .slice()
    .sort((a, b) => {
      if (sortBy === 'popular') return b.views - a.views;
      if (sortBy === 'comments') return b.comments.length - a.comments.length;
      return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
    });

  async function submitDiscussion() {
    formError = '';
    if (newTitle.trim().length < 4 || newBody.trim().length < 10) {
      formError = 'Please enter a title (4+ chars) and discussion body (10+ chars).';
      return;
    }
    submitting = true;
    try {
      const res = await fetch('/api/crypterchat/community', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title: newTitle, bodyMarkdown: newBody, tags: [newTag] })
      });
      const body = await res.json();
      if (!res.ok) {
        formError = body.error || 'Could not publish discussion.';
        return;
      }
      posts = [body.post, ...posts];
      newTitle = '';
      newBody = '';
      composeOpen = false;
      goto(`/community/posts/${body.post.slug}`);
    } catch {
      formError = 'Network error while posting.';
    } finally {
      submitting = false;
    }
  }
</script>

<svelte:head>
  <title>Community | CrypterChat</title>
  <meta name="description" content="CrypterChat developer and operator community for E2EE protocols, ChatScan, and self-hosted relays." />
</svelte:head>

<div class="community-page">
  <div class="container">
    <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; flex-wrap: wrap; border-bottom: 1px solid var(--line); padding-bottom: 24px; margin-bottom: 24px;">
      <div>
        <div style="font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: #1a73e8; margin-bottom: 6px;">
          CrypterChat Network Community
        </div>
        <h1 style="font-size: clamp(2rem, 3.5vw, 2.6rem); font-weight: 800; letter-spacing: -0.025em; margin-bottom: 8px;">
          Protocol &amp; Node Discussions
        </h1>
        <p class="cc-muted" style="max-width: 62ch;">
          Share E2EE benchmarks, ChatScan anchoring notes, smart contract audits, and self-hosted relay guides.
        </p>
      </div>

      <div>
        {#if data.user}
          <button type="button" class="btn btn-primary" on:click={() => (composeOpen = !composeOpen)}>
            {composeOpen ? 'Cancel' : '+ Start Discussion'}
          </button>
        {:else}
          <button type="button" class="btn btn-primary" disabled={walletBusy} on:click={handleConnect}>
            {walletBusy ? 'Opening WalletConnect…' : 'Connect Wallet to Post'}
          </button>
        {/if}
      </div>
    </div>

    {#if composeOpen}
      <div class="dash-panel" style="margin-bottom: 24px;">
        <h2 style="font-size: 18px; font-weight: 700; margin-bottom: 14px;">New Community Discussion</h2>
        {#if formError}
          <div style="color: var(--danger); font-size: 13.5px; margin-bottom: 12px;">{formError}</div>
        {/if}
        <div style="display: grid; gap: 12px;">
          <div>
            <label for="cc-title" style="display: block; font-size: 12.5px; font-weight: 700; margin-bottom: 5px;">Title</label>
            <input id="cc-title" class="cc-input" placeholder="e.g., Optimizing Curve25519 relay throughput..." bind:value={newTitle} />
          </div>
          <div>
            <label for="cc-tag" style="display: block; font-size: 12.5px; font-weight: 700; margin-bottom: 5px;">Topic Tag</label>
            <select id="cc-tag" class="cc-select" bind:value={newTag}>
              {#each data.tags.filter((t) => t !== 'all') as t}
                <option value={t}>{t}</option>
              {/each}
            </select>
          </div>
          <div>
            <label for="cc-body" style="display: block; font-size: 12.5px; font-weight: 700; margin-bottom: 5px;">Discussion Body (Markdown supported)</label>
            <textarea id="cc-body" class="cc-textarea" rows="5" placeholder="Write your protocol benchmark, question, or guide..." bind:value={newBody}></textarea>
          </div>
          <div style="display: flex; gap: 10px;">
            <button type="button" class="btn btn-primary" disabled={submitting} on:click={submitDiscussion}>
              {submitting ? 'Publishing...' : 'Publish Discussion'}
            </button>
            <button type="button" class="cc-btn cc-btn--soft" on:click={() => (composeOpen = false)}>Cancel</button>
          </div>
        </div>
      </div>
    {/if}

    <!-- Filter Bar -->
    <div style="display: flex; gap: 12px; flex-wrap: wrap; align-items: center; margin-bottom: 20px;">
      <input
        type="search"
        class="cc-input"
        style="flex: 1; min-width: 220px;"
        placeholder="Search discussions, tags, authors..."
        bind:value={search}
      />
      <select class="cc-select" style="width: auto; min-width: 150px;" bind:value={selectedTag}>
        {#each data.tags as t}
          <option value={t}>{t === 'all' ? 'All topics' : `#${t}`}</option>
        {/each}
      </select>
      <select class="cc-select" style="width: auto; min-width: 150px;" bind:value={sortBy}>
        <option value="latest">Latest</option>
        <option value="popular">Most viewed</option>
        <option value="comments">Most discussed</option>
      </select>
    </div>

    <!-- Posts Feed -->
    <div style="display: grid; gap: 14px;">
      {#each filtered as post}
        <article class="community-card">
          <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; margin-bottom: 8px;">
            <a href={`/community/posts/${post.slug}`} style="font-size: 18px; font-weight: 700; line-height: 1.35;">
              {#if post.pinned}
                <span class="tag-chip" style="margin-right: 6px; background: #dbeafe; color: #1d4ed8;">Pinned</span>
              {/if}
              {post.title}
            </a>
            <div style="display: flex; gap: 6px; flex-wrap: wrap;">
              {#each post.tags as tag}
                <button type="button" class="tag-chip" on:click={() => (selectedTag = tag)}>#{tag}</button>
              {/each}
            </div>
          </div>

          <p class="cc-muted" style="font-size: 14px; line-height: 1.6; margin-bottom: 14px;">{post.excerpt}</p>

          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; font-size: 13px; border-top: 1px solid var(--line); padding-top: 12px;">
            <div>
              <strong>{post.authorName}</strong>
              <span class="cc-muted"> · {post.date}</span>
            </div>
            <div class="cc-muted" style="display: flex; gap: 16px;">
              <span>{post.views} views</span>
              <span>{post.likes} likes</span>
              <a href={`/community/posts/${post.slug}`} style="color: #1a73e8; font-weight: 600;">
                {post.comments.length} replies →
              </a>
            </div>
          </div>
        </article>
      {:else}
        <div class="dash-panel" style="text-align: center; padding: 48px 20px;">
          <p class="cc-muted">No discussions match your filter.</p>
        </div>
      {/each}
    </div>
  </div>
</div>
