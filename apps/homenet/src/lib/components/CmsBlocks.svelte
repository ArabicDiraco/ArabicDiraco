<script lang="ts">
  import { href, t } from '$lib/i18n/stores';
  import type { Site, SiteBlock, SiteEntry } from '@arabicdiraco/sdk';

  export let site: Site | null = null;
  export let sections: SiteBlock[] = [];
  export let collections: Record<string, SiteEntry[]> = {};

  function keyOf(block: SiteBlock) {
    return [block.collection, block.featuredOnly ? 'featured' : 'all', block.limit || 0].join(':');
  }

  function entriesFor(block: SiteBlock): SiteEntry[] {
    const list = collections[keyOf(block)] ?? [];
    if (!block.filter) return list;
    const wanted = block.filter.trim().toLowerCase();
    return list.filter((e) => (e.kicker ?? '').trim().toLowerCase() === wanted);
  }

  function paragraphs(text?: string): string[] {
    if (!text) return [];
    return text
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
  }

  $: visible = (sections ?? []).filter((b) => b.type !== 'hero');
</script>

{#each visible as block}
  {#if block.type === 'notice'}
    <section class="cms-section">
      <div class="cms-notice" role="note">
        {#if block.heading}<h2>{block.heading}</h2>{/if}
        {#if block.body}<p>{block.body}</p>{/if}
      </div>
    </section>
  {:else if block.type === 'cta'}
    <section class="cms-section cms-cta">
      <div>
        {#if block.heading}<h2>{block.heading}</h2>{/if}
        {#if block.body}<p class="cms-lead">{block.body}</p>{/if}
      </div>
      <div class="cms-actions">
        {#if block.buttonLabel && block.buttonHref}
          <a class="ad-btn" href={$href(block.buttonHref)}>{block.buttonLabel}</a>
        {/if}
        {#if block.linkLabel && block.linkHref}
          <a class="ad-btn ad-btn--outline" href={$href(block.linkHref)}>{block.linkLabel}</a>
        {/if}
      </div>
    </section>
  {:else if block.type === 'text'}
    <section class="cms-section">
      {#if block.heading}<h2>{block.heading}</h2>{/if}
      {#if block.intro}<p class="cms-lead">{block.intro}</p>{/if}
      <div class="cms-prose">
        {#each paragraphs(block.body) as p}
          <p>{p}</p>
        {/each}
      </div>
    </section>
  {:else if block.type === 'split'}
    <section class="cms-section cms-split" class:has-img={!!block.imageUrl}>
      <div>
        {#if block.heading}<h2>{block.heading}</h2>{/if}
        <div class="cms-prose">
          {#each paragraphs(block.body) as p}
            <p>{p}</p>
          {/each}
        </div>
        {#if block.linkLabel && block.linkHref}
          <div class="cms-actions" style="margin-top: 1rem;">
            <a class="ad-btn ad-btn--outline" href={$href(block.linkHref)}>{block.linkLabel}</a>
          </div>
        {/if}
      </div>
      {#if block.imageUrl}
        <img src={block.imageUrl} alt="" class="cms-split-img" loading="lazy" />
      {/if}
    </section>
  {:else if block.type === 'cards'}
    <section class="cms-section">
      {#if block.heading}
        <div class="cms-head">
          <h2>{block.heading}</h2>
          {#if block.linkLabel && block.linkHref}
            <a class="cms-link" href={$href(block.linkHref)}>{block.linkLabel}</a>
          {/if}
        </div>
      {/if}
      {#if block.intro}<p class="cms-lead">{block.intro}</p>{/if}
      <div class="cms-cards">
        {#each block.items ?? [] as item}
          <svelte:element this={item.href ? 'a' : 'article'} href={item.href ? $href(item.href) : undefined} class="ad-card cms-card">
            {#if item.title}<h3>{item.title}</h3>{/if}
            {#if item.text}<p>{item.text}</p>{/if}
          </svelte:element>
        {/each}
      </div>
    </section>
  {:else if block.type === 'contacts'}
    <section class="cms-section">
      {#if block.heading}<h2>{block.heading}</h2>{/if}
      {#if block.intro}<p class="cms-lead">{block.intro}</p>{/if}
      <div class="cms-cards cms-cards--2">
        {#each block.items ?? [] as item}
          {@const email = item.email || site?.contactEmail}
          {@const phone = item.phone || site?.contactPhone}
          <article class="ad-card cms-card">
            {#if item.title}<h3>{item.title}</h3>{/if}
            {#if item.text}<p>{item.text}</p>{/if}
            {#if email || phone}
              <div class="cms-contact-lines">
                {#if email}<a class="cms-link" href="mailto:{email}">{email}</a>{/if}
                {#if phone}<a class="cms-link" dir="ltr" href="tel:{phone.replace(/[^+\d]/g, '')}">{phone}</a>{/if}
              </div>
            {/if}
          </article>
        {/each}
      </div>
    </section>
  {:else if block.type === 'contactDetails' && site}
    <section class="cms-section">
      {#if block.heading}<h2>{block.heading}</h2>{/if}
      <dl class="cms-facts">
        <div>
          <dt>{$t('Company')}</dt>
          <dd>{site.name}</dd>
        </div>
        {#if site.address}
          <div>
            <dt>{$t('Address')}</dt>
            <dd>{site.address}</dd>
          </div>
        {/if}
        {#if site.contactEmail}
          <div>
            <dt>{$t('Email')}</dt>
            <dd><a class="cms-link" href="mailto:{site.contactEmail}">{site.contactEmail}</a></dd>
          </div>
        {/if}
        {#if site.contactPhone}
          <div>
            <dt>{$t('Phone')}</dt>
            <dd><a class="cms-link" dir="ltr" href="tel:{site.contactPhone.replace(/[^+\d]/g, '')}">{site.contactPhone}</a></dd>
          </div>
        {/if}
      </dl>
    </section>
  {:else if block.type === 'collection'}
    {@const entries = entriesFor(block)}
    {#if entries.length > 0 || block.emptyText}
      <section class="cms-section">
        {#if block.heading}<h2>{block.heading}</h2>{/if}
        {#if block.intro}<p class="cms-lead">{block.intro}</p>{/if}
        {#if entries.length > 0}
          <div class="cms-cards">
            {#each entries as entry}
              <article class="ad-card cms-card">
                {#if entry.kicker}<span class="ad-kicker">{entry.kicker}</span>{/if}
                <h3>{entry.title}</h3>
                {#if entry.summary}<p>{entry.summary}</p>{/if}
              </article>
            {/each}
          </div>
        {:else if block.emptyText}
          <p class="cms-lead">{block.emptyText}</p>
        {/if}
      </section>
    {/if}
  {/if}
{/each}

<style>
  .cms-section {
    margin-top: 2.75rem;
  }

  .cms-section h2 {
    font-size: 1.45rem;
    margin-bottom: 0.65rem;
  }

  .cms-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 1rem;
    flex-wrap: wrap;
  }

  .cms-lead {
    margin: 0 0 1.15rem;
    color: var(--ad-muted);
    line-height: 1.6;
    max-width: 68ch;
  }

  .cms-prose {
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
    max-width: 68ch;
  }

  .cms-prose p {
    margin: 0;
    line-height: 1.65;
    color: var(--ad-text);
  }

  .cms-cards {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.15rem;
  }

  .cms-cards--2 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .cms-card {
    padding: 1.35rem;
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .cms-card h3 {
    font-size: 1.05rem;
  }

  .cms-card p {
    margin: 0;
    font-size: 0.9rem;
    line-height: 1.55;
    color: var(--ad-muted);
  }

  .cms-contact-lines {
    margin-top: 0.65rem;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    font-size: 0.88rem;
  }

  .cms-link {
    color: var(--ad-palm);
    font-weight: 500;
  }

  .cms-link:hover {
    text-decoration: underline;
  }

  .cms-cta {
    background: var(--ad-band);
    padding: 1.75rem 1.85rem;
    border-radius: var(--radius-xl);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1.5rem;
    flex-wrap: wrap;
  }

  .cms-cta .cms-lead {
    margin-bottom: 0;
  }

  .cms-actions {
    display: flex;
    gap: 0.65rem;
    flex-wrap: wrap;
  }

  .cms-notice {
    background: var(--ad-band);
    padding: 1.25rem 1.4rem;
    border-radius: var(--radius-lg);
  }

  .cms-notice p {
    margin: 0.35rem 0 0;
    color: var(--ad-muted);
  }

  .cms-split.has-img {
    display: grid;
    grid-template-columns: 1.2fr 1fr;
    gap: 2rem;
    align-items: center;
  }

  .cms-split-img {
    border-radius: var(--radius-lg);
    width: 100%;
    object-fit: cover;
  }

  .cms-facts {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1rem;
    padding: 1.35rem;
    background: var(--ad-band);
    border-radius: var(--radius-lg);
    margin: 0;
  }

  .cms-facts dt {
    font-size: 0.78rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--ad-muted);
  }

  .cms-facts dd {
    margin: 0.25rem 0 0;
    font-size: 0.94rem;
    color: var(--ad-ink);
  }

  @media (max-width: 860px) {
    .cms-cards--2,
    .cms-split.has-img,
    .cms-facts {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 640px) {
    /* Mobile horizontal swipe carousel for CMS cards (e.g. Why HomeNet) */
    .cms-cards {
      display: flex;
      flex-wrap: nowrap;
      overflow-x: auto;
      scroll-snap-type: x mandatory;
      -webkit-overflow-scrolling: touch;
      scrollbar-width: none;
      gap: 0.85rem;
      margin-inline: calc(var(--gutter) * -1);
      padding: 0.25rem var(--gutter) 0.75rem;
      scroll-padding-inline: var(--gutter);
    }

    .cms-cards::-webkit-scrollbar {
      display: none;
    }

    .cms-card {
      flex: 0 0 82%;
      min-width: 264px;
      scroll-snap-align: start;
    }
  }
</style>
