<script lang="ts">
  import { page } from '$app/stores';
  import { l, t } from '$lib/i18n';
  import type { PageData } from './$types';

  export let data: PageData;
</script>

<svelte:head>
  <title>{$t('Shop by Category | Telebey Electronics & Telecom')}</title>
  <meta name="description" content={$t('Browse smartphones, audio, tablets, smartwatches, computers, accessories, 5G/4G networking, gaming, and smart home electronics at Telebey.')} />
  <link rel="canonical" href={`${$page.url.origin}${$page.url.pathname}`} />
</svelte:head>

<div class="tb-container cat-dir">
  <nav class="crumbs" aria-label="Breadcrumb">
    <a href={$l('/')}>{$t('Home')}</a> <span>/</span> <a href={$l('/shop')}>{$t('Shop')}</a> <span>/</span> <span>{$t('Categories')}</span>
  </nav>

  <header class="head">
    <div>
      <h1>{$t('Shop by category')}</h1>
      <p>{$t('All 9 electronics and telecommunications departments — only verified, priced products appear for checkout.')}</p>
    </div>
    <div class="head-links">
      <a href={$l('/brands')} class="btn btn--soft btn--small">{$t('Browse by brand')}</a>
      <a href={$l('/shop')} class="btn btn--ink btn--small">{$t('All products')}</a>
    </div>
  </header>

  <div class="groups">
    {#each data.summary.groups as g (g.slug)}
      <section class="group-card">
        <div class="group-head">
          <h2><a href={$l(`/categories/${g.slug}`)}>{$t(g.name)}</a></h2>
          <span class="pill">{g.publishedCount} {$t('live')}</span>
        </div>
        <p class="desc">{$t(g.description)}</p>
        <div class="subs">
          {#each g.subcategories as sub (sub.slug)}
            <a href={$l(`/categories/${sub.slug}`)} class="sub-chip">
              {$t(sub.name)}
              {#if sub.publishedCount > 0}<b>{sub.publishedCount}</b>{/if}
            </a>
          {/each}
        </div>
      </section>
    {/each}
  </div>
</div>

<style>
  .cat-dir { padding-block: 1.75rem 5rem; display: grid; gap: 1.5rem; }
  .crumbs { display: flex; gap: 0.45rem; font-size: 0.86rem; color: var(--ink-muted, #64748b); }
  .crumbs a { color: inherit; text-decoration: none; }
  .crumbs a:hover { text-decoration: underline; }
  .head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 1rem; }
  .head h1 { font-size: clamp(2rem, 4vw, 3rem); margin: 0 0 0.35rem; }
  .head p { margin: 0; color: var(--ink-muted, #475569); max-width: 44rem; }
  .head-links { display: flex; gap: 0.5rem; flex-wrap: wrap; }
  .groups { display: grid; grid-template-columns: repeat(auto-fill, minmax(310px, 1fr)); gap: 1.15rem; }
  .group-card { background: #fff; border: 1px solid rgba(15, 23, 42, 0.09); border-radius: var(--r-l, 20px); padding: 1.35rem; display: grid; gap: 0.75rem; align-content: start; }
  .group-head { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; }
  .group-head h2 { margin: 0; font-size: 1.25rem; }
  .group-head a { color: var(--ink); text-decoration: none; }
  .group-head a:hover { color: var(--brand, #1479ff); }
  .pill { font-size: 0.76rem; font-weight: 700; padding: 0.2rem 0.6rem; border-radius: 999px; background: var(--pale, #f1f5f9); color: var(--ink); }
  .desc { margin: 0; font-size: 0.9rem; color: var(--ink-muted, #475569); }
  .subs { display: flex; flex-wrap: wrap; gap: 0.45rem; }
  .sub-chip { display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.35rem 0.7rem; border-radius: 999px; background: var(--pale, #f1f5f9); color: var(--ink); font-size: 0.82rem; font-weight: 600; text-decoration: none; }
  .sub-chip:hover { background: var(--ink); color: #fff; }
  .sub-chip b { font-size: 0.74rem; opacity: 0.75; }
</style>
