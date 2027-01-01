<script lang="ts">
  import { page } from '$app/stores';
  import { l, path, t, tx } from '$lib/i18n';
  import { swipeRow } from '$lib/swipeRow';

  export let user: { id: string; displayName: string; username: string; email: string };
  export let phone = '';
  /** The notifications page passes 0, because opening it reads them all. */
  export let unread: number = $page.data.unread ?? 0;

  $: links = [
    { label: tx('Overview'), href: '/account' },
    { label: tx('Lines and data'), href: '/manage-data' },
    ...($page.data.user?.runsCompany ? [{ label: tx('Company'), href: '/company' }] : []),
    { label: tx('Bills'), href: '/billing' },
    { label: tx('Orders'), href: '/order-history' },
    { label: tx('Notifications'), href: '/notifications' },
    { label: tx('Switch on a SIM'), href: '/activate' },
    { label: tx('Settings'), href: '/profile' }
  ];

</script>

<div class="who">
  <div class="tb-container who-in">
    <img src="/stickers/hello.svg" alt="" width="120" height="120" />
    <div>
      <h1>{user.displayName}</h1>
      <p>{user.email}{phone ? `, ${phone}` : ''}</p>
    </div>
  </div>
</div>

<div class="tb-container layout">
  <nav class="swipe-row" aria-label={$t('Account')} use:swipeRow={$path}>
    {#each links as link}
      <a href={$l(link.href)} aria-current={$path === link.href ? 'page' : undefined}>{$t(link.label)}{#if link.href === '/notifications' && unread > 0}<b>{unread}</b>{/if}</a>
    {/each}
    <form method="POST" action="/authentic/logout"><button type="submit">{$t('Sign out')}</button></form>
  </nav>
  <div class="content"><slot /></div>
</div>

<style>
  .who { background: var(--blue); color: var(--ink); }
  .who-in { display: flex; align-items: center; gap: 1rem; padding-block: 1.25rem; }
  .who img { width: 110px; height: auto; margin-inline-start: -0.75rem; }
  .who h1 { font-size: clamp(1.8rem, 4vw, 2.6rem); overflow-wrap: anywhere; }
  .who p { margin-top: 0.3rem; font-weight: 500; overflow-wrap: anywhere; }
  .layout { display: grid; grid-template-columns: 210px minmax(0, 1fr); gap: clamp(1.25rem, 4vw, 3.5rem); padding-block: 2.25rem 5rem; align-items: start; }
  nav { display: grid; gap: 0.15rem; min-width: 0; }
  nav a, nav button { display: block; width: 100%; padding: 0.65rem 0.9rem; border: 0; border-radius: var(--r-s); background: none; color: var(--ink); font-weight: 600; text-align: start; white-space: nowrap; }
  nav a:hover, nav button:hover { background: var(--pale); }
  nav b { display: inline-block; min-width: 1.5em; margin-inline-start: 0.45rem; padding: 0 0.4em; border-radius: 999px; background: var(--ink); color: #fff; font-size: 0.85rem; text-align: center; }
  nav a[aria-current] { background: var(--ink); color: #fff; }
  .content { display: grid; gap: 1.25rem; min-width: 0; }
  @media (max-width: 860px) {
    .layout { grid-template-columns: minmax(0, 1fr); padding-top: 1rem; }
    nav { display: flex; gap: 0.25rem; }
    nav a, nav button { width: auto; }
  }
</style>
