<script lang="ts">
  import { page } from '$app/stores';
  import { l, t } from '$lib/i18n';
  import type { PageData } from './$types';

  export let data: PageData;
  let q = '';

  $: needle = q.trim().toLowerCase();
  const matches = (text: string) => !needle || text.toLowerCase().includes(needle);

  $: core = data.corePages.filter((p) => matches(p.label) || matches(p.href));
  $: legal = data.legalPages.filter((p) => matches(p.label) || matches(p.href));
  $: brands = data.brands.filter((b) => matches(b.name) || matches(b.slug));
  $: products = data.products.filter((p) => matches(p.name) || matches(p.brandName));
  $: countries = data.countries.filter((c) => matches(c.name));
  $: groups = data.categoryGroups
    .map((g) => ({
      ...g,
      subcategories: g.subcategories.filter((s) => matches(s.name) || matches(g.name))
    }))
    .filter((g) => matches(g.name) || g.subcategories.length > 0);
</script>

<svelte:head>
  <title>{$t('Sitemap | Telebey')}</title>
  <meta name="description" content={$t('Complete directory of Telebey pages, eSIM plans, HomeNet, Cloud, electronics categories, brands, products, and roaming countries.')} />
  <link rel="canonical" href={`${$page.url.origin}${$page.url.pathname}`} />
</svelte:head>

<div class="tb-container sm-page">
  <header class="head">
    <div>
      <h1>{$t('Sitemap')}</h1>
      <p>{$t('Every page on Telebey organized by service, electronics category, brand, product, and roaming country.')}</p>
    </div>
    <div class="head-right">
      <input class="input" type="search" bind:value={q} placeholder={$t('Filter pages, products, countries…')} aria-label={$t('Filter sitemap')} />
      <a href="/sitemap.xml" class="btn btn--soft btn--small">XML Sitemap</a>
    </div>
  </header>

  <div class="grid-2">
    {#if core.length > 0}
      <section class="card">
        <h2>{$t('Telebey Pages & Services')} ({core.length})</h2>
        <ul class="link-list">
          {#each core as p (p.href)}
            <li><a href={$l(p.href)}>{$t(p.label)}</a></li>
          {/each}
        </ul>
      </section>
    {/if}

    {#if legal.length > 0}
      <section class="card">
        <h2>{$t('Legal & Compliance')} ({legal.length})</h2>
        <ul class="link-list">
          {#each legal as p (p.href)}
            <li><a href={$l(p.href)}>{$t(p.label)}</a></li>
          {/each}
          <li><a href="/sitemap.xml">sitemap.xml</a></li>
          <li><a href="/robots.txt">robots.txt</a></li>
        </ul>
      </section>
    {/if}
  </div>

  {#if groups.length > 0}
    <section class="card">
      <h2>{$t('Electronics & Telecom Categories')} ({groups.length})</h2>
      <div class="cat-grid">
        {#each groups as g (g.slug)}
          <div class="cat-box">
            <h3><a href={$l(`/categories/${g.slug}`)}>{$t(g.name)}</a></h3>
            <ul>
              {#each g.subcategories as s (s.slug)}
                <li><a href={$l(`/categories/${s.slug}`)}>{$t(s.name)}</a></li>
              {/each}
            </ul>
          </div>
        {/each}
      </div>
    </section>
  {/if}

  {#if brands.length > 0}
    <section class="card">
      <h2>{$t('Brands')} ({brands.length})</h2>
      <div class="chips-wrap">
        {#each brands as b (b.slug)}
          <a href={$l(`/brands/${b.slug}`)} class="pill">{b.name}</a>
        {/each}
      </div>
    </section>
  {/if}

  {#if products.length > 0}
    <section class="card">
      <h2>{$t('Products')} ({products.length})</h2>
      <ul class="link-list cols-3">
        {#each products as p (p.href)}
          <li>
            <a href={$l(p.href)}>{p.name}</a>
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  {#if countries.length > 0}
    <section class="card">
      <h2>{$t('Roaming Countries')} ({countries.length})</h2>
      <div class="chips-wrap">
        {#each countries as c (c.href)}
          <a href={$l(c.href)} class="pill">{c.flag} {c.name}</a>
        {/each}
      </div>
    </section>
  {/if}
</div>

<style>
  .sm-page { padding-block: 2rem 5rem; display: grid; gap: 1.4rem; }
  .head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 1rem; }
  .head h1 { margin: 0 0 0.3rem; font-size: clamp(2rem, 4vw, 3rem); }
  .head p { margin: 0; color: var(--ink-muted, #475569); }
  .head-right { display: flex; gap: 0.6rem; flex-wrap: wrap; align-items: center; }
  .head-right .input { min-width: 240px; }
  .grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 1.15rem; }
  .card { background: #fff; border: 1px solid rgba(15, 23, 42, 0.09); border-radius: var(--r-l, 20px); padding: 1.35rem; display: grid; gap: 0.9rem; align-content: start; }
  .card h2 { margin: 0; font-size: 1.25rem; }
  .link-list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 0.45rem 1rem; }
  .link-list.cols-3 { grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); }
  .link-list a { color: var(--ink); text-decoration: none; font-size: 0.92rem; }
  .link-list a:hover { color: var(--brand, #1479ff); text-decoration: underline; }
  .cat-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 1rem; }
  .cat-box h3 { margin: 0 0 0.4rem; font-size: 1rem; }
  .cat-box h3 a { color: var(--brand, #1479ff); text-decoration: none; }
  .cat-box ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.25rem; }
  .cat-box li a { color: var(--ink); text-decoration: none; font-size: 0.86rem; }
  .cat-box li a:hover { text-decoration: underline; }
  .chips-wrap { display: flex; flex-wrap: wrap; gap: 0.45rem; }
  .pill { padding: 0.35rem 0.75rem; border-radius: 999px; background: var(--pale, #f1f5f9); color: var(--ink); text-decoration: none; font-size: 0.85rem; font-weight: 600; }
  .pill:hover { background: var(--ink); color: #fff; }
</style>
