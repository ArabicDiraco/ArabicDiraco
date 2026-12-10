<script lang="ts">
  import '../app.css';
  import { page } from '$app/state';
  import { safeHref, telHref } from '$lib/text';

  let { data, children } = $props();

  const site = $derived(data.site);
  // Menu bar and footer shared by every DIRACO website (admin: Menu & footer). The API leaves out the links an
  // administrator hid on this product; safeHref is a second check before anything becomes a link.
  type Link = { label: string; href: string; external: boolean };
  const usable = (links: Link[] | undefined) => (links ?? []).filter((l) => l.label && safeHref(l.href));
  const nav = $derived(usable(data.navigation?.header));
  const groups = $derived((data.navigation?.footer ?? []).map((g) => ({ title: g.title, links: usable(g.links) })).filter((g) => g.links.length));
  const primary = $derived(groups[0]);
  const moreLinks = $derived(groups.slice(1).flatMap((g) => g.links));
  const diracoAbout = $derived(data.navigation?.mainSiteUrl ? `${data.navigation.mainSiteUrl}/about` : null);
  const ar = $derived(data.lang === 'ar');
  const year = new Date().getFullYear();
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

  function isActive(href: string) {
    if (!href.startsWith('/') || href.startsWith('//')) return false;
    const path = page.url.pathname;
    return href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`);
  }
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

<header class="ad-topbar">
  <div class="p-wrap ad-topbar-inner">
    <a class="ad-brand" href="/" aria-label={`${data.product.name} home`}>
      {#if site?.logoUrl}<img src={site.logoUrl} alt="" />{/if}
      <span>{data.product.name}</span>
    </a>
    {#if nav.length}
      <nav class="ad-nav" aria-label={ar ? 'القائمة الرئيسية' : 'Main'}>
        {#each nav as link}
          <a
            href={link.href}
            class="ad-nav-link"
            class:active={isActive(link.href)}
            aria-current={isActive(link.href) ? 'page' : undefined}
            target={link.external ? '_blank' : undefined}
            rel={link.external ? 'noopener noreferrer' : undefined}>{link.label}</a>
        {/each}
      </nav>
    {/if}
  </div>
</header>

<main id="main">
  {@render children()}
</main>

<footer class="ad-footer">
  <div class="p-wrap ad-footer-inner">
    {#if primary}
      <nav class="ad-footer-primary" aria-label={primary.title}>
        {#each primary.links as link}
          <a href={link.href} target={link.external ? '_blank' : undefined} rel={link.external ? 'noopener noreferrer' : undefined}>{link.label}</a>
        {/each}
      </nav>
      <hr />
    {/if}
    {#if moreLinks.length}
      <nav class="ad-footer-links" aria-label={ar ? 'المزيد' : 'More'}>
        {#each moreLinks as link}
          <a href={link.href} target={link.external ? '_blank' : undefined} rel={link.external ? 'noopener noreferrer' : undefined}>{link.label}</a>
        {/each}
      </nav>
    {/if}
    {#if email || phone}
      <p class="ad-footer-contact">
        {#if email}<a href="mailto:{email}">{email}</a>{/if}
        {#if phone}<a href={telHref(phone)} dir="ltr">{phone}</a>{/if}
      </p>
    {/if}
    <p class="ad-footer-copy">
      {data.product.name} &copy; {year} &middot; {ar ? 'جزء من' : 'Part of'}
      {#if diracoAbout}<a href={diracoAbout}>DIRACO</a>{:else}DIRACO{/if}
    </p>
    {#if site?.legalNotice}<p class="ad-footer-legal">{site.legalNotice}</p>{/if}
  </div>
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
  /* Menu bar and footer: the same as the main DIRACO website (apps/web Header.svelte and Footer.svelte). */
  .ad-topbar {
    position: sticky;
    top: 0;
    z-index: 30;
    background: #ffffff;
    border-bottom: 1px solid #ebecef;
    box-shadow: 0 1px 2px rgba(16, 18, 24, 0.04);
  }
  .ad-topbar-inner {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: 1.75rem;
    padding-top: 1.125rem;
  }
  .ad-topbar-inner:not(:has(.ad-nav)) {
    padding-bottom: 1.125rem;
  }
  .ad-brand {
    display: inline-flex;
    align-items: center;
    gap: 0.625rem;
    min-width: 0;
    min-height: 2.5rem;
    color: var(--p-ink);
    font-family: var(--p-heading-font);
    font-weight: 800;
    font-size: 1.125rem;
    text-decoration: none;
  }
  .ad-brand img {
    height: 2.5rem;
    width: auto;
    display: block;
  }
  .ad-brand span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .ad-nav {
    order: 3;
    flex: 0 0 100%;
    display: flex;
    align-items: stretch;
    gap: 2rem;
    margin-top: 1rem;
    position: relative;
  }
  /* the line between the logo row and the menu runs the full width of the window */
  .ad-topbar {
    overflow-x: clip;
  }
  .ad-nav::before {
    content: '';
    position: absolute;
    top: 0;
    left: 50%;
    width: 100vw;
    transform: translateX(-50%);
    border-top: 1px solid #ebecef;
    pointer-events: none;
  }
  .ad-nav-link {
    display: inline-flex;
    align-items: center;
    min-height: 3rem;
    padding: 0 0.125rem;
    border-top: 3px solid transparent;
    border-bottom: 3px solid transparent;
    font-family: var(--p-heading-font);
    font-size: 1rem;
    font-weight: 600;
    color: var(--p-ink);
    text-decoration: none;
    white-space: nowrap;
  }
  .ad-nav-link:hover {
    color: var(--p-accent);
  }
  .ad-nav-link.active {
    border-bottom-color: var(--p-accent);
  }
  main {
    min-height: 50vh;
  }
  .ad-footer {
    margin-top: clamp(2.5rem, 6vw, 4rem);
    background: #ffffff;
    border-top: 1px solid #ebecef;
    color: #737373;
    font-size: 0.75rem;
  }
  .ad-footer-inner {
    padding-top: 1.25rem;
    padding-bottom: 1.5rem;
  }
  .ad-footer nav,
  .ad-footer-contact {
    display: flex;
    flex-wrap: wrap;
    column-gap: 1.25rem;
    row-gap: 0.375rem;
    margin: 0;
  }
  .ad-footer a {
    color: inherit;
    text-decoration: none;
  }
  .ad-footer a:hover {
    text-decoration: underline;
  }
  .ad-footer-primary {
    font-size: 0.8125rem;
  }
  .ad-footer hr {
    border: 0;
    border-top: 1px solid #ebecef;
    margin: 0.625rem 0;
  }
  .ad-footer-contact {
    margin-top: 0.75rem;
  }
  .ad-footer-copy {
    margin: 1.25rem 0 0;
  }
  .ad-footer-legal {
    margin: 0.5rem 0 0;
    max-width: 72ch;
  }
  /* Phones and tablets: logo row on top, the links become one row you swipe sideways */
  @media (max-width: 900px) {
    .ad-topbar-inner {
      padding-top: 0.75rem;
    }
    .ad-topbar-inner:not(:has(.ad-nav)) {
      padding-bottom: 0.75rem;
    }
    .ad-nav {
      flex: 0 0 calc(100% + 2 * var(--p-gutter));
      margin: 0.625rem calc(-1 * var(--p-gutter)) 0;
      padding: 0 var(--p-gutter);
      gap: 1.25rem;
      overflow-x: auto;
      scroll-snap-type: x proximity;
      scroll-padding-inline: var(--p-gutter);
      scrollbar-width: none;
    }
    .ad-nav::-webkit-scrollbar {
      display: none;
    }
    .ad-nav {
      border-top: 1px solid #ebecef;
    }
    .ad-nav::before {
      display: none;
    }
    .ad-nav-link {
      min-height: 2.75rem;
      scroll-snap-align: start;
    }
  }
  @media (max-width: 480px) {
    .ad-brand img {
      height: 2.125rem;
    }
  }
</style>
