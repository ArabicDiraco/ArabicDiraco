<script lang="ts">
  import { page } from '$app/stores';
  import { l, lang, t, tx } from '$lib/i18n';
  import { regionName } from '$lib/region';
  import type { PublicNavigation, Site } from '@arabicdiraco/sdk';

  export let navigation: PublicNavigation | null = null;
  export let site: Site | null = null;
  export let diracoUrl = '';

  const year = new Date().getFullYear();

  // Keep props used cleanly by layout while rendering Telebey's 6-column footer design
  $: void navigation;
  $: void site;

  const columns: { title: string; links: { label: string; href: string; external?: boolean }[] }[] = [
    {
      title: tx('Products & Services'),
      links: [
        { label: tx('Mobile Plans'), href: '/plans' },
        { label: tx('Bring Your Own Device'), href: '/activate' },
        { label: tx('Shop Phones'), href: '/shop' },
        { label: tx('Internet Service'), href: '/homenet' },
        { label: tx('Telebey Cloud'), href: '/cloud' },
        { label: tx('5G Network'), href: '/countries' }
      ]
    },
    {
      title: tx('Support'),
      links: [
        { label: tx('Help Center'), href: '/help' },
        { label: tx('Contact Us'), href: '/mail' },
        { label: tx('Device Support'), href: '/esim' },
        { label: tx('Report a Problem'), href: '/mail' },
        { label: tx('Store Locator'), href: '/find-store' }
      ]
    },
    {
      title: tx('Company'),
      links: [
        { label: tx('About Telebey'), href: '/about' },
        { label: tx('Business'), href: '/business' },
        { label: tx('Community'), href: '/community' },
        ...(diracoUrl ? [{ label: tx('Arabic Diraco'), href: diracoUrl, external: true }] : [])
      ]
    },
    {
      title: tx('Resources'),
      links: [
        { label: tx('Countries'), href: '/countries' },
        { label: tx('iPhone App'), href: '/app' },
        { label: tx('Stickers'), href: '/stickers' },
        { label: tx('Sitemap'), href: '/sitemap' },
        { label: tx('Open-Source Licences'), href: '/license' }
      ]
    },
    {
      title: tx('Account'),
      links: [
        { label: tx('My Account'), href: '/account' },
        { label: tx('Pay Bill'), href: '/billing' },
        { label: tx('Order Status'), href: '/order-history' },
        { label: tx('Manage Services'), href: '/manage-data' }
      ]
    },
    {
      title: tx('Legal'),
      links: [
        { label: tx('Terms of Service'), href: '/terms' },
        { label: tx('Privacy Policy'), href: '/privacy' },
        { label: tx('Cookie Policy'), href: '/cookies' }
      ]
    }
  ];
</script>

<footer class="tb-footer">
  <div class="tb-footer-container">
    <div class="tb-footer-grid">
      {#each columns as col}
        <div>
          <h2>{$t(col.title)}</h2>
          <ul>
            {#each col.links as link}
              <li>
                <a
                  href={$l(link.href)}
                  target={link.external ? '_blank' : undefined}
                  rel={link.external ? 'noopener noreferrer' : undefined}
                >
                  {$t(link.label)}
                </a>
              </li>
            {/each}
          </ul>
        </div>
      {/each}
    </div>

    <div class="tb-footer-blurb">
      <p>
        {$t('Telebey sells mobile data on SIM cards and eSIMs, for at home and while you travel. No hidden fees, no long-term contracts, just simple and affordable mobile service.')}
      </p>
    </div>

    {#if $page.data.company?.name}
      <p class="tb-footer-seller">{$t('Telebey is sold by {seller}.', { seller: [$page.data.company.name, $page.data.company.address].filter(Boolean).join(', ') })}</p>
    {/if}
    <div class="tb-footer-bottom">
      <div class="tb-footer-legal">
        <span>{$t('© {year} Telebey & co Inc | Arabic Diraco L.L.C S.O.C | Telebey OÜ | Telebey Int LTD', { year })}</span>
        <a href={$l('/privacy')}>{$t('Privacy Policy')}</a>
        <a href={$l('/terms')}>{$t('Terms of Use')}</a>
        <a href={$l('/legal')}>{$t('Legal')}</a>
        <a href={$l('/sitemap')}>{$t('Sitemap')}</a>
        <a href={$l('/license')}>{$t('License')}</a>
      </div>

      <div class="tb-footer-region">
        <a href={$l('/countries')}>{regionName($page.data.market?.country ?? 'AE', $lang).replace(/^the /, '')}</a>
      </div>
    </div>
  </div>
</footer>

<style>
  .tb-footer {
    margin-top: auto;
    background: #1f242e;
    color: #ffffff;
    padding: 4rem 0;
    font-family: 'DM Sans', var(--font-sans);
  }

  .tb-footer-container {
    width: 100%;
    max-width: var(--container-max);
    margin: 0 auto;
    padding-inline: var(--gutter);
  }

  .tb-footer-grid {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 2rem;
    margin-bottom: 3rem;
  }

  .tb-footer-grid h2 {
    margin: 0 0 1rem;
    font-family: 'Outfit', var(--font-display);
    font-size: 1rem;
    line-height: 1.5rem;
    font-weight: 700;
    color: #ffffff;
  }

  .tb-footer-grid ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .tb-footer-grid a {
    font-size: 0.875rem;
    line-height: 1.25rem;
    color: rgba(255, 255, 255, 0.9);
    text-decoration: none;
    transition: color 150ms ease, opacity 150ms ease;
  }

  .tb-footer-grid a:hover {
    color: #00aeff;
  }

  .tb-footer-blurb {
    border-top: 1px solid rgba(255, 255, 255, 0.2);
    padding-top: 2rem;
    margin-bottom: 2rem;
  }

  .tb-footer-blurb p {
    margin: 0;
    max-width: 56rem;
    font-size: 0.875rem;
    line-height: 1.625;
    color: rgba(255, 255, 255, 0.8);
  }

  .tb-footer-seller {
    margin: 0 0 1rem;
    font-size: 0.875rem;
    color: rgba(255, 255, 255, 0.8);
  }

  .tb-footer-bottom {
    border-top: 1px solid rgba(255, 255, 255, 0.2);
    padding-top: 1rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    font-size: 0.875rem;
    line-height: 1.25rem;
  }

  .tb-footer-legal {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem 1.5rem;
    color: rgba(255, 255, 255, 0.9);
  }

  .tb-footer-legal a,
  .tb-footer-region a {
    color: rgba(255, 255, 255, 0.9);
    text-decoration: none;
    transition: color 150ms ease;
  }

  .tb-footer-legal a:hover,
  .tb-footer-region a:hover {
    color: #00aeff;
  }

  @media (max-width: 1024px) {
    .tb-footer-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }

  @media (max-width: 640px) {
    .tb-footer-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .tb-footer-bottom {
      flex-direction: column;
      align-items: flex-start;
    }
  }
</style>
