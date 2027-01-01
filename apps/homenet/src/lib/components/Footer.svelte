<script lang="ts">
  import { page } from '$app/stores';
  import { LANGS, stripLang, type Lang } from '$lib/i18n';
  import { href, lang, t } from '$lib/i18n/stores';
  import type { PublicNavigation, PublicNavigationGroup, PublicNavigationLink, Site } from '@arabicdiraco/sdk';

  export let navigation: PublicNavigation | null = null;
  export let site: Site | null = null;
  export let diracoUrl = 'http://localhost:3000';

  const LANGUAGE_NAMES: Record<Lang, string> = { en: 'English', ar: 'العربية' };

  /** This page in another language. Search words and city names are dropped: they are in the current language. */
  $: inLanguage = (target: Lang): string => {
    const path = stripLang($page.url.pathname);
    const params = new URLSearchParams($page.url.search);
    for (const key of [...params.keys()]) {
      if (key === 'q' || key === 'city' || key.startsWith('/')) params.delete(key);
    }
    const query = params.toString();
    return `/${target}${path === '/' ? '' : path}${query ? `?${query}` : ''}`;
  };

  const year = new Date().getFullYear();

  function resolveDiracoHref(href: string): string {
    if (!href) return `${diracoUrl}/`;
    if (href.startsWith('http://') || href.startsWith('https://')) return href;
    return `${diracoUrl}${href.startsWith('/') ? href : `/${href}`}`;
  }

  const defaultColumns: PublicNavigationGroup[] = [
    {
      title: 'Media',
      links: [
        { label: 'News', href: '/news', external: false },
        { label: 'Podcasts', href: '/podcasts', external: false },
        { label: 'Live Radio', href: '/radio', external: false },
        { label: 'TV', href: '/tv', external: false },
        { label: 'Books', href: '/books', external: false },
        { label: 'Audio', href: '/audio', external: false }
      ]
    },
    {
      title: 'Explore',
      links: [
        { label: 'Discover', href: '/discover', external: false },
        { label: 'Creators', href: '/creators', external: false },
        { label: 'Search', href: '/search', external: false },
        { label: 'My library', href: '/saved', external: false }
      ]
    },
    {
      title: 'DIRACO',
      links: [
        { label: 'About', href: '/about', external: false },
        { label: 'Our Investments', href: '/investments', external: false },
        { label: 'Our Group', href: '/group', external: false },
        { label: 'Corporate Strategy', href: '/strategy', external: false },
        { label: 'Contact', href: '/contact', external: false }
      ]
    }
  ];

  /** Our own pages; the rest of the footer goes to Arabic Diraco. */
  const OWN_LINKS = [
    { label: 'About HomeNet', href: '/about' },
    { label: 'Contact HomeNet', href: '/contact' },
    { label: 'Real estate news & insights', href: '/news' },
    { label: 'Dubai market insights', href: '/market' },
    { label: 'Privacy policy', href: '/privacy' },
    { label: 'Terms of use', href: '/terms' }
  ];

  const extraMoreLinks: PublicNavigationLink[] = [
    { label: 'Overview', href: '/overview', external: false },
    { label: 'Invest', href: '/invest', external: false },
    { label: 'HomeNet', href: '/', external: false },
    { label: 'Markets', href: '/markets', external: false },
    { label: 'Meetings', href: '/meetings', external: false }
  ];

  /** Admin > HomeNet > Look & Menu can leave out the pages of Arabic Diraco. */
  $: family = $page.data.settings?.family !== false;
  $: columns = navigation?.footer ?? defaultColumns;
  $: primary = columns[0];
  $: cmsFooterLinks = (site?.footerLinks ?? []).filter(
    (l) => l.label && l.href && !OWN_LINKS.some((own) => own.href === l.href)
  );

  $: restLinks = (() => {
    const seen = new Set<string>([
      ...(primary?.links ?? []).map((l) => l.href),
      '/register',
      '/login',
      ...cmsFooterLinks.map((l) => l.href)
    ]);
    const out: { label: string; href: string; external: boolean; local?: boolean }[] = [];

    for (const l of cmsFooterLinks) {
      out.push({ label: l.label, href: l.href, external: l.href.startsWith('http'), local: !l.href.startsWith('http') });
    }

    if (!family) return out;

    const pushDiraco = (l: PublicNavigationLink) => {
      if (seen.has(l.href)) return;
      seen.add(l.href);
      const isLocalHomeNet = l.href === '/' || l.href === '/homenet';
      out.push({
        label: l.label,
        href: isLocalHomeNet ? '/' : resolveDiracoHref(l.href),
        external: l.external,
        local: isLocalHomeNet
      });
    };

    for (const l of extraMoreLinks) pushDiraco(l);
    for (const l of navigation?.header ?? []) pushDiraco(l);
    for (const col of columns.slice(1)) {
      for (const l of col.links) pushDiraco(l);
    }
    return out;
  })();
</script>

<footer class="ad-footer">
  <div class="ad-footer-inner">
    {#if family}
      <nav class="ad-footer-primary" aria-label={$t(primary?.title || 'Media')}>
        {#each primary?.links ?? [] as link}
          <a
            href={resolveDiracoHref(link.href)}
            target={link.external ? '_blank' : undefined}
            rel={link.external ? 'noopener noreferrer' : undefined}>{$t(link.label)}</a>
        {/each}
        <span class="ad-footer-ar" lang="ar" dir="rtl">درعكو العربية</span>
      </nav>

      <hr />
    {/if}

    <nav class="ad-footer-links" aria-label={$t('More')}>
      <a href={$href('/login')}>{$t('Become a member')}</a>
      <a href={$href('/login')}>{$t('Log in')}</a>
      {#each OWN_LINKS as link}
        <a href={$href(link.href)}>{$t(link.label)}</a>
      {/each}
      {#each restLinks as link}
        <a
          href={link.local ? $href(link.href) : link.href}
          target={link.external ? '_blank' : undefined}
          rel={link.external ? 'noopener noreferrer' : undefined}>{$t(link.label)}</a>
      {/each}
    </nav>

    <nav class="ad-footer-lang" aria-label={$t('Language')}>
      {#each LANGS as l}
        <a
          href={inLanguage(l)}
          lang={l}
          hreflang={l}
          aria-current={l === $lang ? 'true' : undefined}
          data-sveltekit-reload
          data-sveltekit-preload-data="off">{LANGUAGE_NAMES[l]}</a>
      {/each}
    </nav>

    <p class="ad-footer-copy"><bdi dir="ltr">&copy; {year} Arabic Diraco Inc | Arabic Diraco L.L.C S.O.C | HomeNet L.L.C S.O.C</bdi></p>
  </div>
</footer>

<style>
  .ad-footer {
    margin-top: auto;
    background: #ffffff;
    border-top: 1px solid var(--ad-line);
    color: #737373;
    font-size: 0.75rem;
  }

  .ad-footer-inner {
    max-width: var(--container-max);
    margin: 0 auto;
    padding: 1.25rem var(--gutter) 1.5rem;
  }

  .ad-footer nav {
    display: flex;
    flex-wrap: wrap;
    column-gap: 1.25rem;
    row-gap: 0.375rem;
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

  .ad-footer-ar {
    font-size: 0.8125rem;
  }

  .ad-footer hr {
    border: 0;
    border-top: 1px solid var(--ad-line);
    margin: 0.625rem 0;
  }

  .ad-footer .ad-footer-lang {
    margin-top: 1.1rem;
    column-gap: 0.5rem;
    font-size: 0.8125rem;
  }

  .ad-footer-lang a {
    padding: 0.35rem 0.85rem;
    border: 1px solid var(--ad-line);
    border-radius: 999px;
    font-weight: 600;
  }

  .ad-footer-lang a[aria-current] {
    border-color: var(--ad-ink);
    color: var(--ad-ink);
  }

  .ad-footer-copy {
    margin: 1.25rem 0 0;
  }
</style>
