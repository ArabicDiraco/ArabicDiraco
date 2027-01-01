<script lang="ts">
  import { articleParts } from '$lib/article';
  import Seo from '$lib/components/Seo.svelte';
  import { formatDay } from '$lib/dates';
  import { href, lang, t } from '$lib/i18n/stores';

  export let data;
  $: article = data.article;
  $: image = article.imageUrl || '/homenet/art/terrace.svg';
</script>

<Seo
  title="{article.title} | {$t('HomeNet')}"
  description={article.summary || article.body}
  image={article.imageUrl}
  type="article"
  hidden={article.example}
  facts={{
    '@type': 'NewsArticle',
    headline: article.title,
    datePublished: article.publishedAt || undefined,
    image: new URL(image, data.siteOrigin).href,
    author: { '@type': 'Organization', name: article.author },
    publisher: { '@type': 'Organization', name: 'HomeNet', logo: `${data.siteOrigin}/icon-512.png` }
  }}
/>

<div class="hn-container">
  <article class="na">
    <a class="na-back" href={$href('/news')}>{$t('← All news')}</a>
    <p class="ad-kicker">{article.category}{#if article.example}&nbsp;· {$t('Example')}{/if}</p>
    <h1>{article.title}</h1>
    <p class="na-by">
      {article.author}{#if article.publishedAt}&nbsp;·
        <time datetime={article.publishedAt}>{formatDay(article.publishedAt, $lang)}</time>{/if}
    </p>
    <img src={image} alt="" />
    {#if article.summary}<p class="na-summary">{article.summary}</p>{/if}
    <div class="na-text">
      {#each articleParts(article.body) as part}
        {#if part.heading}<h2>{part.text}</h2>{:else}<p>{part.text}</p>{/if}
      {/each}
    </div>
  </article>

  {#if data.others.length > 0}
    <section class="na-more">
      <h2>{$t('More news')}</h2>
      <div class="na-grid">
        {#each data.others as n (n.id)}
          <a href={$href(`/news/${n.slug}`)}>
            <img src={n.imageUrl || '/homenet/art/terrace.svg'} alt="" loading="lazy" />
            <span class="ad-kicker">{n.category}</span>
            <strong>{n.title}</strong>
          </a>
        {/each}
      </div>
    </section>
  {/if}
</div>

<style>
  .na {
    max-width: 720px;
    margin-inline: auto;
    padding-block: 2rem 2.5rem;
  }

  .na-back {
    display: inline-block;
    margin-bottom: 1.25rem;
    font-size: 0.88rem;
    color: var(--ad-muted);
  }

  .na-back:hover {
    color: var(--ad-ink);
  }

  h1 {
    margin-top: 0.4rem;
    font-size: clamp(1.75rem, 4vw, 2.5rem);
    line-height: 1.18;
    overflow-wrap: anywhere;
  }

  .na-by {
    margin: 0.7rem 0 1.4rem;
    font-size: 0.88rem;
    color: var(--ad-muted);
  }

  .na > img {
    width: 100%;
    aspect-ratio: 16 / 9;
    border-radius: var(--hn-radius);
    object-fit: cover;
    background: var(--ad-fill);
  }

  .na-summary {
    margin: 1.6rem 0 0;
    font-size: 1.1rem;
    font-weight: 500;
    line-height: 1.6;
  }

  .na-text {
    margin-top: 1.1rem;
    line-height: 1.8;
    overflow-wrap: anywhere;
  }

  .na-text h2 {
    margin: 1.7rem 0 0.35rem;
    font-size: 1.2rem;
  }

  .na-text p {
    margin: 0;
    white-space: pre-line;
  }

  .na-more {
    padding-block: 2rem 3rem;
    border-top: 1px solid var(--ad-line);
  }

  .na-more h2 {
    margin-bottom: 1.1rem;
    font-size: 1.35rem;
  }

  .na-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr));
    gap: 1.35rem;
  }

  .na-grid a {
    display: grid;
    align-content: start;
    gap: 0.4rem;
  }

  .na-grid img {
    width: 100%;
    aspect-ratio: 16 / 10;
    border-radius: var(--hn-radius);
    object-fit: cover;
    background: var(--ad-fill);
  }

  .na-grid strong {
    font-family: var(--font-display);
    line-height: 1.35;
    color: var(--ad-ink);
  }

  .na-grid a:hover strong {
    text-decoration: underline;
  }
</style>
