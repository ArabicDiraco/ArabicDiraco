<script lang="ts">
  import type { PublicNavigation, Site } from '@arabicdiraco/sdk';

  export let navigation: PublicNavigation | null = null;
  export let site: Site | null = null;
  export let diracoUrl = 'http://localhost:3000';

  const year = new Date().getFullYear();

  // Keep props used cleanly by layout while rendering Telebey's 6-column footer design
  $: void navigation;
  $: void site;

  const columns = [
    {
      title: 'Products & Services',
      links: [
        { label: 'Mobile Plans', href: '/plans' },
        { label: 'Bring Your Own Device', href: '/activate' },
        { label: 'Shop Phones', href: '/shop' },
        { label: 'Internet Service', href: '/homenet' },
        { label: '5G Network', href: '/' }
      ]
    },
    {
      title: 'Support',
      links: [
        { label: 'Help Center', href: '/community' },
        { label: 'Contact Us', href: '/mail' },
        { label: 'Device Support', href: '/activate' },
        { label: 'Network Status', href: '/api/telebey/health' },
        { label: 'Store Locator', href: '/find-store' }
      ]
    },
    {
      title: 'Company',
      links: [
        { label: 'About Telebey', href: '/' },
        { label: 'Business', href: '/business' },
        { label: 'Community', href: '/community' },
        { label: 'Arabic Diraco', href: diracoUrl, external: true }
      ]
    },
    {
      title: 'Resources',
      links: [
        { label: 'Coverage Map', href: '/find-store' },
        { label: 'Developer Portal', href: '/license' }
      ]
    },
    {
      title: 'Account',
      links: [
        { label: 'My Account', href: '/account' },
        { label: 'Pay Bill', href: '/billing' },
        { label: 'Order Status', href: '/order-history' },
        { label: 'Manage Services', href: '/manage-data' }
      ]
    },
    {
      title: 'Legal',
      links: [
        { label: 'Terms of Service', href: '/terms' },
        { label: 'Privacy Policy', href: '/privacy' },
        { label: 'Cookie Policy', href: '/cookies' }
      ]
    }
  ];
</script>

<footer class="tb-footer">
  <div class="tb-footer-container">
    <div class="tb-footer-grid">
      {#each columns as col}
        <div>
          <h4>{col.title}</h4>
          <ul>
            {#each col.links as link}
              <li>
                <a
                  href={link.href}
                  target={link.external ? '_blank' : undefined}
                  rel={link.external ? 'noopener noreferrer' : undefined}
                >
                  {link.label}
                </a>
              </li>
            {/each}
          </ul>
        </div>
      {/each}
    </div>

    <div class="tb-footer-blurb">
      <p>
        Telebey provides next-generation mobile network services with nationwide 5G coverage. Experience fast, reliable
        connectivity with flexible plans designed for your lifestyle. No hidden fees, no long-term contracts, just simple
        and affordable mobile service.
      </p>
    </div>

    <div class="tb-footer-bottom">
      <div class="tb-footer-legal">
        <span>&copy; {year} Arabic Diraco Inc | Arabic Diraco L.L.C S.O.C | Telebey OÜ</span>
        <a href="/privacy">Privacy Policy</a>
        <a href="/terms">Terms of Use</a>
        <a href="/legal">Legal</a>
        <a href="/license">License</a>
      </div>

      <div class="tb-footer-region">
        <a href="/find-store">United States</a>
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

  .tb-footer-grid h4 {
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
