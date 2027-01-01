<script lang="ts">
  import CmsBlocks from '$lib/components/CmsBlocks.svelte';
  import Seo from '$lib/components/Seo.svelte';
  import Sticker from '$lib/components/Sticker.svelte';
  import { href, t } from '$lib/i18n/stores';
  import type { StickerName } from '$lib/stickers';

  export let data;
  $: page = data.cms?.page;

  const PARTS: { sticker: StickerName; title: string; text: string; link: string; label: string }[] = [
    {
      sticker: 'saved',
      title: 'Find a home',
      text: 'Look for homes and offices to buy or to rent, save the ones you like, and chat with the owner or the advisor.',
      link: '/',
      label: 'Search homes'
    },
    {
      sticker: 'signin',
      title: 'Place your home',
      text: 'Sell or rent out your own home, or list homes as an agent. HomeNet checks every home and its permit before it goes online.',
      link: '/submit',
      label: 'Add a listing'
    },
    {
      sticker: 'market',
      title: 'Know the market',
      text: 'See what homes in Dubai really sold and rented for, per area, from the open records of the Dubai Land Department.',
      link: '/market',
      label: 'Dubai market insights'
    },
    {
      sticker: 'locked',
      title: 'Stay safe',
      text: 'Report a home, a person or a chat when something is wrong, and block people you do not want to hear from. We look at every report.',
      link: '/contact',
      label: 'Contact HomeNet'
    }
  ];
</script>

<Seo
  title={page?.seoTitle || $t('{title} | HomeNet (homenet.ae)', { title: $t('About HomeNet') })}
  description={page?.seoDescription || page?.summary || $t('HomeNet is the real estate site of Arabic Diraco for Dubai: homes and offices for sale and for rent, from owners and advisors.')}
/>

<div class="hn-container ab">
  {#if page?.kicker}<p class="ad-kicker">{page.kicker}</p>{/if}
  <h1>{page?.title || $t('About HomeNet')}</h1>
  <p class="ab-lead">
    {page?.summary || $t('HomeNet is the real estate site of Arabic Diraco for Dubai: homes and offices for sale and for rent, from owners and advisors.')}
  </p>

  {#if page}
    <CmsBlocks site={data.site} sections={page.sections} collections={data.cms?.collections ?? {}} />
  {:else}
    <ul>
      {#each PARTS as part}
        <li>
          <Sticker name={part.sticker} size="64px" />
          <div>
            <h2>{$t(part.title)}</h2>
            <p>{$t(part.text)}</p>
            <a href={$href(part.link)}>{$t(part.label)}</a>
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .ab {
    padding-block: 2.5rem 3.5rem;
  }

  h1 {
    margin-top: 0.35rem;
    font-size: clamp(1.9rem, 4vw, 2.7rem);
  }

  .ab-lead {
    max-width: 62ch;
    margin: 0.75rem 0 0;
    font-size: 1.05rem;
    line-height: 1.65;
    color: var(--ad-muted);
  }

  ul {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 2.5rem 3rem;
    margin: 2.75rem 0 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    gap: 1.25rem;
  }

  h2 {
    font-size: 1.2rem;
  }

  li p {
    margin: 0.4rem 0 0.7rem;
    line-height: 1.65;
    color: var(--ad-muted);
  }

  li a {
    font-weight: 600;
    color: var(--hn-action);
  }

  li a:hover {
    text-decoration: underline;
  }

  @media (max-width: 820px) {
    ul {
      grid-template-columns: minmax(0, 1fr);
      gap: 2rem;
    }
  }
</style>
