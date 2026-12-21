<script lang="ts">
  import { page } from '$app/stores';
  import type { ContentType } from '@arabicdiraco/sdk';

  export let contentId: string;
  export let contentType: ContentType = 'Article';
  export let isSaved: boolean = false;
  export let title: string = '';
  export let slug: string = '';
  export let author: string = '';

  let isLoading = false;

  async function handleToggleSave() {
    if (isLoading) return;
    if (!$page.data.user) {
      window.location.href = `/login?redirectTo=${encodeURIComponent($page.url.pathname)}`;
      return;
    }

    isLoading = true;
    const prevSaved = isSaved;

    // Optimistic toggle
    isSaved = !isSaved;

    try {
      const res = await fetch('/api/social/save', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ contentId, contentType, title, slug, author })
      });
      if (res.status === 401) {
        window.location.href = `/login?redirectTo=${encodeURIComponent($page.url.pathname)}`;
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { isSaved: boolean };
      isSaved = data.isSaved;
    } catch {
      isSaved = prevSaved;
    } finally {
      isLoading = false;
    }
  }
</script>

<button
  type="button"
  class="save-btn"
  class:saved={isSaved}
  on:click={handleToggleSave}
  disabled={isLoading}
  aria-label={isSaved ? 'Remove from Saved' : 'Save for Later'}
  aria-pressed={isSaved}
>
  <svg width="20" height="20" viewBox="0 0 24 24" fill={isSaved ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="2">
    <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
  </svg>
  <span class="label">{isSaved ? 'Saved' : 'Save'}</span>
</button>

<style>
  .save-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.4rem 0.8rem;
    border-radius: var(--radius-md);
    background: var(--bg-secondary);
    color: var(--text-secondary);
    font-size: 0.875rem;
    font-weight: 600;
    transition: all 0.15s ease;
  }

  .save-btn:hover {
    color: var(--accent);
    background: var(--accent-subtle);
  }

  .save-btn.saved {
    color: var(--accent);
    background: var(--accent-subtle);
  }
</style>
