<script lang="ts">
  import Seo from '$lib/components/Seo.svelte';
  import { lang, t } from '$lib/i18n/stores';
  import { LEGAL, type LegalKey } from '$lib/legal';
  export let page: LegalKey;
  $: text = LEGAL[$lang][page];
</script>

<Seo title="{text.title} | {$t('HomeNet')}" description={text.parts[0].text} />

<article class="hn-container le">
  <h1>{text.title}</h1>
  <p class="le-date">{$t('Last changed: {date}', { date: text.updated })}</p>
  {#each text.parts as part}
    <h2>{part.title}</h2>
    <p>{part.text}</p>
  {/each}
</article>

<style>
  .le {
    max-width: 720px;
    padding-block: 2.5rem 4rem;
  }

  h1 {
    margin: 0;
    font-size: clamp(1.8rem, 4vw, 2.4rem);
  }

  .le-date {
    margin: 0.5rem 0 0;
    font-size: 0.9rem;
    color: var(--ad-muted);
  }

  h2 {
    margin: 2rem 0 0.5rem;
    font-size: 1.15rem;
  }

  .le p {
    line-height: 1.7;
  }
</style>
