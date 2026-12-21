<script lang="ts">
  import { page } from '$app/stores';
  import '$lib/bank.css';
  import AccountSwitch from '$lib/components/bank/AccountSwitch.svelte';

  /**
   * Shell for every dashboard page (the Diraco Pay banking app), in two shapes:
   * - Personal: one row with the tabs on the left and the Personal / Business switch on the right, then the page at full
   *   width. Who you are and your customer number are in the avatar menu at the top right.
   * - Business: a side menu with the business, the switch and the business menu (Home, Get paid, Sales …), with the
   *   page next to it (a merchant back office).
   * On tablets and phones both menus become one sideways-scrolling row of tabs above the page.
   */
  $: path = $page.url.pathname;
  $: membership = $page.data.membership;
  $: business = membership?.type === 'business';

  const personal = [
    { href: '/dashboard', label: 'Overview', icon: 'M3 12l9-8 9 8M5 10v10h14V10' },
    { href: '/dashboard/accounts', label: 'Accounts', icon: 'M3 7h18v12H3zM3 11h18M7 15h3' },
    { href: '/dashboard/activity', label: 'Activity', icon: 'M3 12h4l3-8 4 16 3-8h4' },
    { href: '/dashboard/send', label: 'Send', icon: 'M5 12h14M13 6l6 6-6 6' },
    { href: '/dashboard/receive', label: 'Receive', icon: 'M19 12H5M11 6l-6 6 6 6' },
    { href: '/dashboard/card', label: 'Card', icon: 'M3 6h18v12H3zM3 10h18M7 15h4' },
    { href: '/dashboard/wallet', label: 'Wallet', icon: 'M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 7l12-4v4M16 13h2' },
    { href: '/dashboard/receipts', label: 'Invoices', icon: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6' },
    { href: '/dashboard/profile', label: 'Profile', icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0' }
  ];
  const businessMenu = [
    { href: '/dashboard', label: 'Home', icon: 'M3 12l9-8 9 8M5 10v10h14V10' },
    { href: '/dashboard/get-paid', label: 'Get paid', icon: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2' },
    { href: '/dashboard/online', label: 'Online payments', icon: 'M2 6h20v12H2zM2 10h20M6 15h4M15 15h3' },
    { href: '/dashboard/sales', label: 'Sales', icon: 'M4 20V10M10 20V4M16 20v-7M22 20H2' },
    { href: '/dashboard/accounts', label: 'Accounts', icon: 'M3 7h18v12H3zM3 11h18M7 15h3' },
    { href: '/dashboard/send', label: 'Payouts', icon: 'M5 12h14M13 6l6 6-6 6' },
    { href: '/dashboard/card', label: 'Cards', icon: 'M3 6h18v12H3zM3 10h18M7 15h4' },
    { href: '/dashboard/team', label: 'Team', icon: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M17 11a3 3 0 1 0 0-6M22 21a6 6 0 0 0-4-5.6' },
    { href: '/dashboard/activity', label: 'Activity', icon: 'M3 12h4l3-8 4 16 3-8h4' }
  ];
  const more = [
    { href: '/help', label: 'Help', icon: 'M12 18h.01M9.1 9a3 3 0 1 1 4.2 2.7c-.8.4-1.3 1.1-1.3 2v.3M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z' },
    { href: '/app', label: 'Get the App', icon: 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2' }
  ];
  const isActive = (href: string, p: string) => (href === '/dashboard' ? p === href : p === href || p.startsWith(href + '/'));
</script>

{#if business}
  <div class="dash-bg">
    <div class="container biz">
      <aside class="side" aria-label="Business menu">
        <div class="who">
          <span class="avatar biz-mark" aria-hidden="true">{(membership?.displayName ?? 'B').charAt(0).toUpperCase()}</span>
          <span class="who-text"><b>{membership?.displayName}</b><em>Business · {membership?.role}</em></span>
        </div>
        <div class="side-switch"><AccountSwitch compact /></div>
        <nav class="tabs">
          {#each businessMenu as item}
            {@const active = isActive(item.href, path)}
            <a href={item.href} class="side-link" class:active aria-current={active ? 'page' : undefined}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={item.icon} /></svg>
              {item.label}
            </a>
          {/each}
        </nav>
        <nav class="more" aria-label="More">
          {#each more as item}
            <a href={item.href} class="side-link">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={item.icon} /></svg>
              {item.label}
            </a>
          {/each}
          <form method="POST" action="/auth/logout">
            <button type="submit" class="side-link">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" /></svg>
              Sign out
            </button>
          </form>
        </nav>
      </aside>
      <div class="page"><slot /></div>
    </div>
  </div>
{:else}
  <div class="dash-bg">
    <header class="head">
      <div class="container head-row">
        <nav class="head-tabs" aria-label="Account menu">
          {#each personal as item}
            {@const active = isActive(item.href, path)}
            <a href={item.href} class:active aria-current={active ? 'page' : undefined}>{item.label}</a>
          {/each}
        </nav>
        <div class="head-switch"><AccountSwitch dense /></div>
      </div>
    </header>
    <div class="container page wide"><slot /></div>
  </div>
{/if}

<style>
  .dash-bg { flex: 1; background: #ffffff; }

  .avatar { flex: none; width: 2.5rem; height: 2.5rem; border-radius: 50%; object-fit: cover; }
  .biz-mark { display: grid; place-items: center; background: var(--ad-ink); color: #ffffff; font-family: var(--ad-heading-font); font-weight: 600; }
  .biz-mark { border-radius: 0.75rem; }
  .who { display: flex; align-items: center; gap: 0.75rem; min-width: 0; }
  .who-text { display: grid; min-width: 0; font-size: 0.875rem; }
  .who-text b, .who-text em { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .who-text em { font-style: normal; font-size: 0.75rem; color: var(--ad-muted); text-transform: capitalize; }
  .page { min-width: 0; }

  /* ---------- Personal: header band with tabs ---------- */
  .head { background: #ffffff; border-bottom: 1px solid var(--ad-line); }
  .head-row { display: flex; align-items: center; gap: 1.5rem; }
  .head-tabs { display: flex; flex: 1 1 auto; min-width: 0; gap: 2rem; overflow-x: auto; scrollbar-width: none; }
  .head-switch { flex: none; max-width: 50%; }
  .head-tabs::-webkit-scrollbar { display: none; }
  .head-tabs a { flex: none; padding: 1.125rem 0 1rem; border-bottom: 2px solid transparent; font-size: 0.9375rem; font-weight: 600; color: var(--ad-muted); text-decoration: none; white-space: nowrap; }
  .head-tabs a:hover { color: var(--ad-ink); }
  .head-tabs a.active { border-bottom-color: var(--ad-ink); color: var(--ad-ink); }
  .wide { padding-block: 2rem 4rem; }

  /* ---------- Business: side menu ---------- */
  .biz { display: grid; grid-template-columns: 15.5rem minmax(0, 1fr); gap: 2.5rem; padding-block: 2rem 4rem; }
  .side { position: sticky; top: 6rem; align-self: start; display: flex; flex-direction: column; gap: 1rem; padding: 1.25rem 0.75rem; border-radius: var(--radius-xl); background: #ffffff; border: 1px solid var(--ad-border); }
  .side .who { padding: 0 0.5rem; }
  .side-switch { padding: 0 0.25rem; }
  .tabs, .more { display: grid; gap: 0.125rem; }
  .more { padding-top: 0.75rem; border-top: 1px dashed var(--ad-line); }
  .more form { display: contents; }
  .side-link { display: flex; align-items: center; gap: 0.75rem; width: 100%; padding: 0.5625rem 0.75rem; border: 0; border-radius: var(--radius-md); background: none; font: inherit; font-size: 0.9375rem; font-weight: 500; color: var(--ad-muted); text-decoration: none; white-space: nowrap; cursor: pointer; }
  .side-link:hover { background: var(--ad-fill); color: var(--ad-ink); }
  .side-link.active { background: var(--ad-fill); color: var(--ad-ink); font-weight: 650; }
  .side-link.active svg { color: var(--ad-ink); }

  @media (max-width: 960px) {
    .biz { grid-template-columns: minmax(0, 1fr); gap: 1.25rem; padding-top: 1.25rem; }
    .side { position: static; padding: 0; background: none; border: 0; gap: 0.75rem; }
    .side .who, .more { display: none; }
    .side-switch { padding: 0; }
    .tabs { display: flex; gap: 0.25rem; padding: 0.25rem; border-radius: 999px; background: var(--ad-fill); overflow-x: auto; scrollbar-width: none; }
    .tabs::-webkit-scrollbar { display: none; }
    .tabs .side-link { flex: 1 0 auto; justify-content: center; width: auto; border-radius: 999px; font-size: 0.875rem; }
    .tabs .side-link.active { background: var(--ad-ink); color: #ffffff; }
    .tabs .side-link.active svg { color: #ffffff; }
    .head-row { gap: 1rem; }
    .head-tabs { gap: 1.5rem; }
  }

  @media (max-width: 640px) {
    .tabs .side-link svg { display: none; }
    .wide { padding-top: 1.5rem; }
  }
</style>
