<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import CoverArt from '$components/audio/CoverArt.svelte';
  import FollowButton from '$components/social/FollowButton.svelte';
  import { count } from '$lib/listen';

  export let data;

  /** "podbean.com" of a.b.podbean.com, but "nostalgie.com.lb" stays whole. */
  function domain(website: string): string {
    const parts = new URL(website).hostname.split('.');
    return parts.slice(/^(com|gov|co|org|net|edu)$/.test(parts.at(-2) ?? '') ? -3 : -2).join('.');
  }
  const pageHref = (page: number) => `/creators?${new URLSearchParams({ ...(data.query && { q: data.query }), page: String(page) })}`;
</script>

<SeoHead
  title="Creators: who makes what you find here — Arabic Diraco"
  description="The publishers, stations, podcast makers, volunteers and sources behind the news, radio, books and prices on Arabic Diraco."
/>

<div class="au-page">
  <header class="au-hero">
    <div>
      <h1 class="au-hero-big">Creators</h1>
      <p class="lead">
        The people and companies behind what you read, hear and look up here. Do you make something yourself?
        <a href="/support?about=work#write">Write to us</a>.
      </p>
    </div>
  </header>

  {#if data.people.length}
    <section aria-label="On Diraco">
      <ul class="au-list">
        {#each data.people as person (person.id)}
          <li class="au-row">
            <div class="au-row-art"><CoverArt title={person.displayName} image={person.avatarUrl} round showTitle={false} size={180} /></div>
            <div class="au-row-main">
              <h2 class="au-row-title"><a href="/creators/{person.username}">{person.displayName}</a></h2>
              <p class="au-meta"><span>@{person.username}</span>{#if person.followerCount}<span class="sep"></span><span>{count(person.followerCount, 'follower')}</span>{/if}</p>
            </div>
            <span class="follow"><FollowButton creatorId={person.id} /></span>
          </li>
        {/each}
      </ul>
      {#if data.pages > 1}
        <nav class="pages" aria-label="More people">
          {#if data.page > 1}<a class="ad-btn ad-btn--outline ad-btn--auto" href={pageHref(data.page - 1)}>Previous</a>{/if}
          <span>Page {data.page} of {data.pages}</span>
          {#if data.page < data.pages}<a class="ad-btn ad-btn--outline ad-btn--auto" href={pageHref(data.page + 1)}>Next</a>{/if}
        </nav>
      {/if}
    </section>
  {/if}

  {#each data.groups as group, i (group.title)}
    <section class="group" aria-labelledby="makers-{i}">
      <div class="about">
        <h2 class="au-section-title" id="makers-{i}">{group.title}</h2>
        <p>{group.text}</p>
      </div>
      <ul>
        {#each group.makers as m (m.name)}
          <li>
            <div class="who">
              <h3 dir="auto">{#if m.href}<a href={m.href}>{m.name}</a>{:else}{m.name}{/if}</h3>
              {#if m.note}<p dir="auto">{m.note}</p>{/if}
            </div>
            {#if m.website}<a class="site" href={m.website} target="_blank" rel="noopener" aria-label="{domain(m.website)}, the website of {m.name}">{domain(m.website)}</a>{/if}
          </li>
        {/each}
      </ul>
    </section>
  {/each}
</div>

<style>
  .lead {
    max-width: 36rem;
    margin: 0.75rem 0 0;
    line-height: 1.55;
    color: var(--ad-muted);
  }

  .lead a {
    font-weight: 600;
    color: var(--ad-palm);
  }

  .follow {
    position: relative;
    z-index: 1;
    flex: none;
  }

  .pages {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 1rem;
    margin-top: 2rem;
    color: var(--ad-muted);
  }

  .group {
    display: grid;
    grid-template-columns: 16rem minmax(0, 1fr);
    gap: 1rem 3rem;
    margin-top: 2.5rem;
    padding-top: 2rem;
    border-top: 1px solid var(--ad-line);
  }

  .about p {
    margin: 0.5rem 0 0;
    font-size: 0.9375rem;
    line-height: 1.55;
    color: var(--ad-muted);
  }

  ul:not(.au-list) {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .group li {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 1.25rem;
    padding: 0.75rem 0;
  }

  .group li + li {
    border-top: 1px dashed var(--ad-line);
  }

  .group li:first-child {
    padding-top: 0.25rem;
  }

  .who {
    min-width: 0;
  }

  h3 {
    margin: 0;
    font-size: 1.0625rem;
    font-weight: 600;
    line-height: 1.35;
    text-align: left;
    overflow-wrap: anywhere;
    color: var(--ad-ink);
  }

  h3 a {
    color: inherit;
    text-decoration: none;
  }

  h3 a:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .who p {
    margin: 0.125rem 0 0;
    font-size: 0.875rem;
    line-height: 1.45;
    text-align: left;
    color: var(--ad-muted);
  }

  .site {
    flex: 0 1 auto;
    max-width: 45%;
    font-size: 0.875rem;
    text-align: right;
    overflow-wrap: anywhere;
    color: var(--ad-palm);
    text-decoration: none;
  }

  .site:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  @media (max-width: 760px) {
    .group {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
