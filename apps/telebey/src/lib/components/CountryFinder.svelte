<script lang="ts">
  import { PARTS, codeOf, slugOf } from '$lib/countries';
  import { l, lang, t } from '$lib/i18n';
  import { swipeRow } from '$lib/swipeRow';

  export let countries: { name: string; flag: string }[];
  export let query = '';
  /** Off when the page has its own search field. */
  export let search = true;
  /** On phones: two rows that swipe sideways, instead of the whole list below each other. */
  export let swipe = false;

  let part = '';
  let list: HTMLUListElement | undefined;

  $: all = countries
    .map((c) => ({ name: c.name, flag: c.flag, code: codeOf(c.flag), slug: slugOf(c.name), label: $t(c.name) }))
    .sort((a, b) => a.label.localeCompare(b.label, $lang));
  $: parts = PARTS.filter((p) => all.some((c) => p.codes.includes(c.code)));
  $: codes = PARTS.find((p) => p.name === part)?.codes;
  $: q = query.trim().toLowerCase();
  // Searching looks everywhere, so a country never seems missing because another part of the world is chosen.
  $: if (q) part = '';
  $: found = all.filter((c) => (q ? c.label.toLowerCase().includes(q) || c.name.toLowerCase().includes(q) : !codes || codes.includes(c.code)));
  $: if (found) list?.scrollTo({ left: 0 });

  function choose(name: string) {
    part = name;
    query = '';
  }
</script>

<div class="tools">
  {#if parts.length > 1}
    <div class="chips swipe-row" role="group" aria-label={$t('Part of the world')} use:swipeRow={part}>
      <button type="button" aria-pressed={!part} on:click={() => choose('')}>{$t('All')}</button>
      {#each parts as p (p.name)}<button type="button" aria-pressed={part === p.name} on:click={() => choose(p.name)}>{$t(p.name)}</button>{/each}
    </div>
  {/if}
  {#if search}<input class="input" type="search" bind:value={query} placeholder={$t('Search a country')} aria-label={$t('Search a country')} autocomplete="off" />{/if}
</div>
<p class="muted" role="status">{q || part ? $t('{n} of {total} match', { n: found.length, total: all.length }) : $t('{n} countries on the list', { n: all.length })}</p>

{#if found.length > 0}
  <ul bind:this={list} class:swipe class:one={found.length < 7}>
    {#each found as c (c.slug)}
      <li>
        <a href={$l(`/countries/${c.slug}`)}>
          {#if c.code}<img src="/flags/{c.code}.svg" alt="" width="64" height="64" loading="lazy" />{:else}<span class="emoji" aria-hidden="true">{c.flag}</span>{/if}
          <bdi>{c.label}</bdi>
        </a>
      </li>
    {/each}
  </ul>
{:else}
  <p class="none">
    {$t('“{query}” isn’t on our list yet.', { query })}
    <a class="link" href={$l('/mail?subject=Travel coverage')}>{$t('Ask us about it')}</a>
  </p>
{/if}

<style>
  .tools { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 1rem; }
  .input { width: 17rem; }
  .muted { margin: 1rem 0 1.5rem; }
  ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(5.5rem, 1fr)); gap: 1.5rem 0.75rem; margin: 0; padding: 0; list-style: none; }
  a:not(.link) { display: grid; justify-items: center; gap: 0.55rem; color: var(--ink); font-weight: 600; font-size: 0.97rem; line-height: 1.2; text-align: center; }
  a:not(.link):hover bdi { text-decoration: underline; text-underline-offset: 4px; }
  img, .emoji { width: 4rem; height: 4rem; border-radius: 50%; box-shadow: 0 0 0 2.5px var(--ink); transition: transform 160ms ease; }
  a:hover img { transform: rotate(-6deg) scale(1.05); }
  .emoji { display: grid; place-items: center; background: var(--pale); font-size: 2rem; }
  .none { font-size: 1.15rem; }

  @media (max-width: 860px) {
    .tools { display: grid; grid-template-columns: minmax(0, 1fr); }
    .input { width: 100%; }
    ul { grid-template-columns: repeat(auto-fill, minmax(5rem, 1fr)); }
    ul.swipe {
      grid-template: repeat(2, auto) / none;
      grid-auto-flow: column;
      grid-auto-columns: 5.4rem;
      margin-inline: calc(var(--gutter) * -1);
      row-gap: 1rem;
      padding: 5px var(--gutter);
      overflow-x: auto;
      overscroll-behavior-x: contain;
      scrollbar-width: none;
    }
    ul.swipe.one { grid-template-rows: auto; }
    ul.swipe::-webkit-scrollbar { display: none; }
  }
</style>
