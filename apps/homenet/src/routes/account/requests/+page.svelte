<script lang="ts">
  import { formatDay, formatMoment } from '$lib/dates';
  import { href, lang, t } from '$lib/i18n/stores';
  export let data;
</script>

<h1>{$t('Viewing requests')}</h1>

{#if data.requests.length === 0}
  <p class="ac-empty">{$t('When someone asks for a viewing of your home, you see it here.')}</p>
{:else}
  <ul>
    {#each data.requests as r (r.id)}
      <li class="ad-card">
        <div class="rq-head">
          <strong>{r.name}</strong>
          <span>{formatMoment(r.createdAt, $lang)}</span>
        </div>
        {#if r.propertyId}
          <a class="rq-home" href={$href(`/properties/${r.propertyId}`)}>{r.propertyTitle}</a>
        {:else}
          <p>{$t('Question for you')}</p>
        {/if}
        {#if r.preferredDate}<p>{$t('Preferred date')}: {formatDay(r.preferredDate, $lang)}</p>{/if}
        {#if r.message}<p class="rq-text">{r.message}</p>{/if}
        <div class="rq-contact">
          <a class="ad-btn ad-btn--outline" href="mailto:{r.email}"><bdi dir="ltr">{r.email}</bdi></a>
          {#if r.phone}
            <a class="ad-btn ad-btn--outline" href="tel:{r.phone.replace(/[^+\d]/g, '')}"><bdi dir="ltr">{r.phone}</bdi></a>
          {/if}
        </div>
      </li>
    {/each}
  </ul>
{/if}

<style>
  ul {
    display: grid;
    gap: 0.9rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    padding: 1.1rem 1.25rem;
    overflow-wrap: anywhere;
  }

  .rq-head {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
  }

  .rq-head span,
  p {
    font-size: 0.86rem;
    color: var(--ad-muted);
  }

  p {
    margin: 0.4rem 0 0;
  }

  .rq-text {
    font-size: 0.95rem;
    line-height: 1.55;
    color: var(--ad-text);
    white-space: pre-line;
  }

  .rq-home {
    display: inline-block;
    margin-top: 0.3rem;
    font-size: 0.9rem;
    font-weight: 600;
    color: var(--hn-action);
  }

  .rq-contact {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 0.9rem;
  }
</style>
