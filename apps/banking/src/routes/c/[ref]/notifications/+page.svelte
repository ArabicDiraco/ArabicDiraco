<script lang="ts">
  import { date } from '$lib/format';
  import { translator } from '$lib/i18n';

  let { data } = $props();
  const t = $derived(translator(data.lang));
  const unread = $derived(data.notifications.some((n) => !n.read));
  /** Links from the API are paths inside the customer's area; anything else is shown as text. */
  const local = (link: string | null) => (link && link.startsWith('/') && !link.startsWith('//') ? link : null);
</script>

<section class="ad-card edge" style="max-width: 46rem">
  <div class="spread">
    <h2>{t('notifications.title')}</h2>
    {#if unread}<form method="POST" action="?/read"><button class="ad-btn ad-btn--outline ad-btn--sm">{t('notifications.markRead')}</button></form>{/if}
  </div>
  {#if data.notifications.length === 0}
    <p class="muted">{t('notifications.empty')}</p>
  {:else}
    <ul class="list">
      {#each data.notifications as n}
        <li class:unread={!n.read}>
          <div class="spread"><strong>{n.title}</strong><small class="muted">{date(n.createdAtUtc, data.lang)}</small></div>
          <p>{n.body}</p>
          {#if local(n.link)}<a href={local(n.link)}>{t('common.view')} →</a>{/if}
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .list {
    list-style: none;
    display: flex;
    flex-direction: column;
  }
  .list li {
    padding: 0.875rem 0;
    border-top: 1px dashed var(--ad-line);
  }
  .unread strong::before {
    content: '';
    display: inline-block;
    width: 0.5rem;
    height: 0.5rem;
    margin-inline-end: 0.5rem;
    border-radius: 50%;
    background: var(--ad-palm);
    vertical-align: middle;
  }
</style>
