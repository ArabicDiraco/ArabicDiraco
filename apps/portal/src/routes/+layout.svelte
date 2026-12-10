<script lang="ts">
  import '../app.css';
  import { page } from '$app/state';
  import { isExternal, safeHref, telHref } from '$lib/text';

  let { data, children } = $props();

  const site = $derived(data.site);
  const nav = $derived((site?.navigation ?? []).filter((l) => safeHref(l.href)));
  const footerLinks = $derived((site?.footerLinks ?? []).filter((l) => safeHref(l.href)));
  const email = $derived(data.settings.supportEmail || site?.contactEmail);
  const phone = $derived(data.settings.supportPhone || site?.contactPhone);

  /** The page's own SEO wins, then the product's settings, then the website's defaults, then the product name. */
  const pageData = $derived(page.data as { page?: { seoTitle?: string | null; seoDescription?: string | null; ogImageUrl?: string | null; title?: string } });
  const title = $derived(
    pageData.page?.seoTitle ||
      (pageData.page?.title && page.url.pathname !== '/' ? `${pageData.page.title} · ${data.product.name}` : null) ||
      data.settings.seoTitle ||
      site?.defaultSeoTitle ||
      data.product.name
  );
  const description = $derived(
    pageData.page?.seoDescription || data.settings.seoDescription || site?.defaultSeoDescription || data.product.description || ''
  );
  const ogImage = $derived(pageData.page?.ogImageUrl || data.settings.ogImageUrl || site?.defaultOgImageUrl);
  const canonical = $derived(data.primaryHost ? `https://${data.primaryHost}${page.url.pathname === '/' ? '' : page.url.pathname}` : null);
  const analyticsId = $derived(data.settings.analyticsId && /^[A-Za-z0-9._-]{2,64}$/.test(data.settings.analyticsId) ? data.settings.analyticsId : null);

  let menuOpen = $state(false);
  $effect(() => {
    page.url.pathname;
    menuOpen = false;
  });
</script>

<svelte:head>
  <title>{title}</title>
  {#if description}<meta name="description" content={description} />{/if}
  <meta property="og:title" content={title} />
  <meta property="og:site_name" content={data.product.name} />
  {#if description}<meta property="og:description" content={description} />{/if}
  {#if ogImage}<meta property="og:image" content={ogImage} />{/if}
  {#if canonical}<link rel="canonical" href={canonical} />{/if}
  {#if analyticsId && data.settings.analyticsProvider === 'plausible'}
    <script defer data-domain={analyticsId} src="https://plausible.io/js/script.js"></script>
  {:else if analyticsId && data.settings.analyticsProvider === 'google'}
    <script async src="https://www.googletagmanager.com/gtag/js?id={analyticsId}"></script>
    <script src="/ga-init.js" data-id={analyticsId}></script>
  {/if}
</svelte:head>

<a class="skip" href="#main">Skip to content</a>

<header class="top">
  <div class="p-wrap top-inner">
    <a class="brand" href="/">
      {#if site?.logoUrl}<img src={site.logoUrl} alt="" />{/if}
      <span>{data.product.name}</span>
    </a>
    {#if nav.length}
      <button class="menu-btn" aria-expanded={menuOpen} aria-controls="site-nav" onclick={() => (menuOpen = !menuOpen)}>
        <span class="sr">Menu</span>
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d={menuOpen ? 'M6 6l12 12M18 6L6 18' : 'M4 7h16M4 12h16M4 17h16'} stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
      </button>
      <nav id="site-nav" class:open={menuOpen} aria-label="Main">
        {#each nav as link}
          {@const href = safeHref(link.href)}
          <a {href} aria-current={page.url.pathname === href ? 'page' : undefined} target={isExternal(href) ? '_blank' : undefined} rel={isExternal(href) ? 'noopener noreferrer' : undefined}>{link.label}</a>
        {/each}
      </nav>
    {/if}
  </div>
</header>

<main id="main">
  {@render children()}
</main>

<footer class="foot">
  <div class="p-wrap foot-inner">
    <div class="foot-main">
      <p class="foot-name">{data.product.name}</p>
      {#if site?.footerText}<p class="p-muted">{site.footerText}</p>{:else if data.product.description}<p class="p-muted">{data.product.description}</p>{/if}
      {#if email || phone}
        <p class="foot-contact">
          {#if email}<a class="p-link" href="mailto:{email}">{email}</a>{/if}
          {#if phone}<a class="p-link" href={telHref(phone)}>{phone}</a>{/if}
        </p>
      {/if}
    </div>
    {#if footerLinks.length}
      <nav class="foot-links" aria-label="Footer">
        {#each footerLinks as link}
          {@const href = safeHref(link.href)}
          <a {href} target={isExternal(href) ? '_blank' : undefined} rel={isExternal(href) ? 'noopener noreferrer' : undefined}>{link.label}</a>
        {/each}
      </nav>
    {/if}
  </div>
  {#if site?.legalNotice}<div class="p-wrap legal p-muted">{site.legalNotice}</div>{/if}
</footer>

<style>
  .skip {
    position: absolute;
    left: -9999px;
  }
  .skip:focus {
    left: 1rem;
    top: 1rem;
    z-index: 10;
    background: #fff;
    padding: 0.5rem 1rem;
    border-radius: var(--p-radius);
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
  }
  .top {
    position: sticky;
    top: 0;
    z-index: 5;
    background: rgba(255, 255, 255, 0.94);
    backdrop-filter: saturate(1.4) blur(12px);
    box-shadow: 0 1px 0 var(--p-card-line);
  }
  .top-inner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    min-height: 64px;
  }
  .brand {
    display: inline-flex;
    align-items: center;
    gap: 0.625rem;
    color: var(--p-ink);
    font-family: var(--p-heading-font);
    font-weight: 800;
    font-size: 1.0625rem;
    text-decoration: none;
    min-width: 0;
  }
  .brand img {
    height: 32px;
    width: auto;
  }
  .brand span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  nav#site-nav {
    display: flex;
    gap: 0.25rem;
  }
  nav#site-nav a {
    padding: 0.5rem 0.75rem;
    border-radius: 999px;
    color: var(--p-text);
    text-decoration: none;
    font-weight: 500;
    font-size: 0.9375rem;
  }
  nav#site-nav a:hover,
  nav#site-nav a[aria-current='page'] {
    background: var(--p-fill);
    color: var(--p-ink);
  }
  .menu-btn {
    display: none;
    border: 0;
    background: var(--p-fill);
    color: var(--p-ink);
    width: 44px;
    height: 44px;
    border-radius: 999px;
    align-items: center;
    justify-content: center;
    cursor: pointer;
  }
  main {
    min-height: 50vh;
  }
  .foot {
    background: var(--p-band);
    margin-top: clamp(2.5rem, 6vw, 4rem);
    padding: 2.5rem 0 2rem;
  }
  .foot-inner {
    display: flex;
    justify-content: space-between;
    gap: 2rem;
    flex-wrap: wrap;
  }
  .foot-main {
    max-width: 52ch;
  }
  .foot-name {
    font-family: var(--p-heading-font);
    font-weight: 800;
    color: var(--p-ink);
    margin-bottom: 0.5rem;
  }
  .foot-contact {
    display: flex;
    gap: 1rem;
    flex-wrap: wrap;
  }
  .foot-links {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .foot-links a {
    color: var(--p-text);
    text-decoration: none;
  }
  .foot-links a:hover {
    text-decoration: underline;
  }
  .legal {
    margin-top: 1.5rem;
    font-size: 0.8125rem;
  }
  @media (max-width: 760px) {
    .menu-btn {
      display: inline-flex;
    }
    nav#site-nav {
      display: none;
      position: absolute;
      top: 64px;
      left: 0;
      right: 0;
      flex-direction: column;
      background: #fff;
      padding: 0.5rem var(--p-gutter) 1rem;
      box-shadow: 0 12px 24px rgba(18, 20, 23, 0.08);
    }
    nav#site-nav.open {
      display: flex;
    }
    nav#site-nav a {
      padding: 0.75rem;
    }
  }
</style>
