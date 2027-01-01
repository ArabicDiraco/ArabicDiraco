<script lang="ts">
  import { page } from '$app/stores';
  import { l, t } from '$lib/i18n';
  import type { PageData } from './$types';

  export let data: PageData;
</script>

<svelte:head>
  <title>{$t('Brands | Telebey Electronics & Telecom')}</title>
  <meta name="description" content={$t('Explore verified global electronics and telecom brands at Telebey: Apple, Samsung, Sony, JBL, TP-Link, Lenovo, HP, Dell, ASUS, Garmin, and Telebey.')} />
  <link rel="canonical" href={`${$page.url.origin}${$page.url.pathname}`} />
</svelte:head>

<div class="tb-container brands-page">
  <nav class="crumbs" aria-label="Breadcrumb">
    <a href={$l('/')}>{$t('Home')}</a> <span>/</span> <a href={$l('/shop')}>{$t('Shop')}</a> <span>/</span> <span>{$t('Brands')}</span>
  </nav>

  <header class="head">
    <h1>{$t('Shop by brand')}</h1>
    <p>{$t('Authorized electronics and telecommunications manufacturers catalogued in Telebey.')}</p>
  </header>

  <div class="brand-grid">
    {#each data.brands as b (b.slug)}
      <a href={$l(`/brands/${b.slug}`)} class="brand-card">
        <strong>{b.name}</strong>
        <span>
          {b.publishedCount > 0
            ? $t('{n} ready to order', { n: b.publishedCount })
            : b.catalogCount > 0
              ? $t('{n} in catalog review', { n: b.catalogCount })
              : $t('Coming soon')}
        </span>
      </a>
    {/each}
  </div>
</div>

<style>
  .brands-page { padding-block: 1.75rem 5rem; display: grid; gap: 1.5rem; }
  .crumbs { display: flex; gap: 0.45rem; font-size: 0.86rem; color: var(--ink-muted, #64748b); }
  .crumbs a { color: inherit; text-decoration: none; }
  .head h1 { font-size: clamp(2rem, 4vw, 3rem); margin: 0 0 0.35rem; }
  .head p { margin: 0; color: var(--ink-muted, #475569); }
  .brand-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 0.9rem; }
  .brand-card { background: #fff; border: 1px solid rgba(15, 23, 42, 0.09); border-radius: var(--r-l, 18px); padding: 1.25rem; display: grid; gap: 0.35rem; text-decoration: none; color: var(--ink); transition: border-color 0.15s ease, transform 0.15s ease; }
  .brand-card:hover { border-color: var(--brand, #1479ff); transform: translateY(-2px); }
  .brand-card strong { font-size: 1.15rem; }
  .brand-card span { font-size: 0.84rem; color: var(--ink-muted, #64748b); }
</style>
