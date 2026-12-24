<script lang="ts">
  import { page } from '$app/stores';
  import type { ContentType } from '@arabicdiraco/sdk';
  import type { Lang } from '$lib/news/articleView';

  export let title: string;
  export let url: string = '';
  export let contentId: string = '';
  export let contentType: ContentType = 'Article';
  export let count: number = 0;
  export let lang: Lang = 'en';

  const WORDS: Record<Lang, { share: string; copied: string }> = { en: { share: 'Share', copied: 'Link copied' }, ar: { share: 'مشاركة', copied: 'تم نسخ الرابط' } };
  $: words = WORDS[lang];

  let copied = false;

  async function record(channel: string) {
    if (!contentId) return;
    try {
      const res = await fetch('/api/social/share', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ contentId, contentType, channel })
      });
      if (res.status === 200) {
        const data = (await res.json()) as { shareCount: number };
        count = data.shareCount;
      }
    } catch {
      /* non-fatal */
    }
  }

  async function handleShare() {
    const shareUrl = url || (typeof window !== 'undefined' ? window.location.href : $page.url.href);

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title, url: shareUrl });
        await record('native');
        return;
      } catch (err) {
        // Closing the share menu is not a reason to copy the link.
        if ((err as Error).name === 'AbortError') return;
      }
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(shareUrl);
        copied = true;
        setTimeout(() => (copied = false), 2000);
      } catch {
        /* ignore clipboard denial */
      }
    }
    await record('clipboard');
  }
</script>

<button
  type="button"
  class="share-btn"
  on:click={handleShare}
>
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
    <circle cx="18" cy="5" r="3" />
    <circle cx="6" cy="12" r="3" />
    <circle cx="18" cy="19" r="3" />
    <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
    <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
  </svg>
  <span aria-live="polite">{copied ? words.copied : words.share}</span>
  {#if count > 0}<span class="count">{count}</span>{/if}
</button>

<style>
  .share-btn {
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

  .share-btn:hover {
    color: var(--text-primary);
    background: var(--bg-tertiary);
  }

  .count {
    font-variant-numeric: tabular-nums;
    color: var(--ad-muted);
  }
</style>
