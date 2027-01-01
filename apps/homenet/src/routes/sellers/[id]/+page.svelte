<script lang="ts">
  import { enhance } from '$app/forms';
  import PropertyCard from '$lib/components/PropertyCard.svelte';
  import Report from '$lib/components/Report.svelte';
  import Seo from '$lib/components/Seo.svelte';
  import { styleVars } from '$lib/homeStyle';
  import { count, href, t } from '$lib/i18n/stores';
  export let data;
  $: seller = data.seller;
</script>

<Seo title={$t('{name} | HomeNet seller', { name: seller.displayName })} description={seller.bio} type="profile" hidden={!data.listings.length} />

<div class="se" style={styleVars({ theme: seller.theme, corners: 'round' })}>
  <div class="hn-container">
    <section class="ad-card se-hero">
      <div class="se-band"></div>
      <img src={seller.avatarUrl} alt="" />
      <div class="se-text">
        <h1>{seller.displayName}</h1>
        <p>{$t('Private seller')} · {$t('Member since {year}', { year: seller.createdAt.slice(0, 4) })}</p>
        {#if seller.bio}<p class="se-bio">{seller.bio}</p>{/if}
        <div class="hn-form-actions se-actions">
          {#if data.isMe}
            <a class="ad-btn" href={$href('/account/profile')}>{$t('Edit profile')}</a>
          {:else if data.member}
            <form method="POST" action={data.blocked ? '?/unblock' : '?/block'} use:enhance>
              <button class="ad-btn" class:ad-btn--danger={!data.blocked}>{$t(data.blocked ? 'Unblock' : 'Block this person')}</button>
            </form>
          {/if}
          {#if !data.isMe}<Report about="member" id={seller.id} />{/if}
        </div>
      </div>
    </section>

    {#if data.blocked}
      <p class="se-note">{$t('You blocked this person. Their homes are hidden and you cannot message each other.')}</p>
    {:else}
      <h2>{$count('activeListing', data.listings.length)}</h2>
      <div class="se-grid">
        {#each data.listings as p (p.id)}
          <PropertyCard property={p} showCategory showHeart={false} />
        {/each}
      </div>
    {/if}
  </div>
</div>

<style>
  .se {
    padding-block: 2rem 3rem;
  }

  .se-hero {
    overflow: hidden;
    padding: 0 clamp(1.1rem, 4vw, 2rem) 1.75rem;
  }

  .se-band {
    height: 96px;
    margin-inline: calc(clamp(1.1rem, 4vw, 2rem) * -1);
    background: linear-gradient(120deg, var(--hn-panel), var(--hn-action));
  }

  .se-hero img {
    width: 104px;
    height: 104px;
    margin-top: -52px;
    border: 4px solid #ffffff;
    border-radius: 50%;
    object-fit: cover;
    background: #ffffff;
  }

  .se-text p {
    margin: 0.35rem 0 0;
    color: var(--ad-muted);
  }

  .se-text .se-bio {
    max-width: 65ch;
    margin-top: 0.85rem;
    line-height: 1.6;
    color: var(--ad-text);
    white-space: pre-line;
  }

  h1,
  .se-bio {
    overflow-wrap: anywhere;
  }

  .se-actions {
    margin-top: 1rem;
  }

  h2 {
    margin: 2.25rem 0 1.1rem;
    font-size: 1.35rem;
  }

  .se-note {
    margin-top: 2rem;
    color: var(--ad-muted);
  }

  .se-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr));
    gap: 1.35rem;
  }
</style>
