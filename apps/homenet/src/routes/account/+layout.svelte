<script lang="ts">
  import Seo from '$lib/components/Seo.svelte';
  import { page } from '$app/stores';
  import { stripLang } from '$lib/i18n';
  import { href, t } from '$lib/i18n/stores';
  export let data;

  const TABS = [
    ['/account', 'Overview'],
    ['/account/listings', 'My listings'],
    ['/account/requests', 'Viewing requests'],
    ['/account/messages', 'Messages'],
    ['/account/style', 'My home page'],
    ['/account/profile', 'Profile']
  ] as const;

  $: path = stripLang($page.url.pathname);
  $: isCurrent = (tab: string) => (tab === '/account' ? path === tab : path.startsWith(tab));
  $: title = TABS.find(([tab]) => isCurrent(tab))?.[1] ?? 'Overview';
</script>

<Seo title="{$t(title)} | {$t('HomeNet')}" hidden />

<div class="hn-container ac" class:ac--chat={path.startsWith('/account/messages/')}>
  <aside>
    <div class="ac-who">
      <img src={data.profile.avatarUrl} alt="" />
      <div>
        <strong>{data.profile.displayName}</strong>
        <span>{$t({ buyer: 'Buyer or renter', seller: 'Private seller or landlord', agent: 'Agent' }[data.profile.kind])}</span>
      </div>
    </div>
    <nav aria-label={$t('Your account')}>
      {#each TABS as [tab, label]}
        <a href={$href(tab)} class:active={isCurrent(tab)} aria-current={isCurrent(tab) ? 'page' : undefined}>
          {$t(label)}
          {#if tab === '/account/listings' && data.toPermit > 0}<b aria-label={$t('{n} new', { n: data.toPermit })}>{data.toPermit}</b>{/if}
        </a>
      {/each}
    </nav>
    <form class="ac-logout" method="POST" action="/authentic/logout">
      <button type="submit">{$t('Sign out')}</button>
    </form>
  </aside>
  <div class="ac-main"><slot /></div>
</div>

<style>
  .ac {
    display: grid;
    grid-template-columns: 220px minmax(0, 1fr);
    gap: 2.5rem;
    padding-block: 2rem 3.5rem;
  }

  .ac-who {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin-bottom: 1.25rem;
  }

  .ac-who img {
    width: 48px;
    height: 48px;
    border-radius: 50%;
    object-fit: cover;
    flex: none;
  }

  .ac-who div {
    min-width: 0;
  }

  .ac-who strong,
  .ac-who span {
    display: block;
    overflow-wrap: anywhere;
  }

  .ac-who strong {
    color: var(--ad-ink);
  }

  .ac-who span {
    font-size: 0.8rem;
    color: var(--ad-muted);
  }

  nav {
    display: grid;
    gap: 0.2rem;
  }

  nav a {
    padding: 0.6rem 0.9rem;
    border-radius: 10px;
    font-size: 0.92rem;
    font-weight: 600;
    color: var(--ad-text);
    white-space: nowrap;
    transition: background 140ms ease, color 140ms ease;
  }

  nav a:hover {
    background: var(--ad-fill);
  }

  nav a.active {
    background: var(--ad-ink);
    color: #ffffff;
  }

  nav b {
    display: inline-block;
    min-width: 1.25rem;
    margin-inline-start: 0.35rem;
    padding: 0.05rem 0.35rem;
    border-radius: 999px;
    background: #c04e37;
    color: #ffffff;
    font-size: 0.72rem;
    line-height: 1.5;
    text-align: center;
  }

  .ac-logout {
    margin-top: 1rem;
  }

  .ac-logout button {
    width: 100%;
    text-align: start;
    padding: 0.6rem 0.9rem;
    border: 0;
    border-radius: 10px;
    background: transparent;
    color: var(--ad-muted);
    font: inherit;
    font-size: 0.9rem;
    font-weight: 600;
    cursor: pointer;
    transition: background 140ms ease, color 140ms ease;
  }

  .ac-logout button:hover {
    background: var(--ad-fill);
    color: var(--ad-ink);
  }

  .ac-main :global(h1) {
    margin-bottom: 1.25rem;
    font-size: clamp(1.5rem, 3vw, 2rem);
  }

  .ac-main :global(.ac-empty) {
    padding: 2rem 1.5rem;
    border-radius: var(--radius-xl);
    background: var(--ad-band);
    color: var(--ad-muted);
    line-height: 1.6;
  }

  .ac-main :global(.ac-empty p) {
    margin: 0 0 1rem;
  }

  @media (max-width: 860px) {
    /* An open chat gets the whole small screen; its back arrow leads to the messages. */
    .ac--chat aside {
      display: none;
    }

    .ac {
      grid-template-columns: minmax(0, 1fr);
      gap: 1.5rem;
      padding-top: 1.25rem;
    }

    nav {
      display: flex;
      overflow-x: auto;
      scrollbar-width: none;
      margin-inline: calc(var(--gutter) * -1);
      padding-inline: var(--gutter);
    }
  }
</style>
