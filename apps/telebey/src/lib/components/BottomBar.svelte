<script lang="ts">
  import { navigating } from '$app/stores';
  import { l, path, t, tx } from '$lib/i18n';
  import { stripLang } from '$lib/i18n/paths';

  /** The bar that floats at the bottom of phones, like the one in the app. */
  const items = [
    { label: tx('Home'), href: '/', icon: 'M3.5 10.6 12 3.4l8.500 7.200V19a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2ZM9.500 21v-6.500h5V21' },
    { label: tx('Plans'), href: '/plans', icon: 'M7.500 2.800h6l5 5v11a2.400 2.400 0 0 1-2.400 2.400H7.900a2.400 2.400 0 0 1-2.400-2.400v-14a2 2 0 0 1 2-2ZM9.700 11.500h4.600a1.200 1.200 0 0 1 1.200 1.200v3.600a1.200 1.200 0 0 1-1.200 1.200H9.700a1.200 1.200 0 0 1-1.200-1.200v-3.600a1.200 1.200 0 0 1 1.200-1.200Z' },
    { label: tx('Shop'), href: '/shop', icon: 'M5 8h14l1 13H4ZM8.500 10.500V7a3.500 3.500 0 0 1 7 0v3.500' },
    { label: tx('My data'), href: '/manage-data', icon: 'M12 3.200V12l6.200 6.200A8.800 8.800 0 1 1 12 3.200ZM15.500 3.900a8.800 8.800 0 0 1 4.600 10.900l-4.600-4.300Z' },
    { label: tx('Help'), href: '/help', icon: 'M7.900 20A9 9 0 1 0 4 16.100L2.800 21.200ZM9.600 9.300a2.500 2.500 0 0 1 4.900.8c0 1.700-2.500 2.200-2.500 3.600M12 16.700v.1' }
  ];
  // The tab lights up at the tap, not once its page is there.
  $: at = $navigating?.to ? stripLang($navigating.to.url.pathname) : $path;
  $: here = (href: string) => (href === '/' ? at === '/' : at === href || at.startsWith(`${href}/`));
</script>

<nav aria-label={$t('Shortcuts')}>
  {#each items as i (i.href)}
    <a href={$l(i.href)} aria-current={here(i.href) ? 'page' : undefined}>
      <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={i.icon} /></svg>
      {$t(i.label)}
    </a>
  {/each}
</nav>

<style>
  nav { display: none; }
  @media (max-width: 768px) {
    nav {
      position: fixed;
      z-index: 40;
      inset-inline: 0.75rem;
      bottom: max(0.75rem, env(safe-area-inset-bottom));
      display: flex;
      max-width: 27rem;
      margin-inline: auto;
      padding: 4px;
      border-radius: 99px;
      background: linear-gradient(rgb(255 255 255 / 0.82), rgb(255 255 255 / 0.68));
      box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.65), 0 0 0 0.5px rgb(16 32 58 / 0.14), 0 10px 32px rgb(16 32 58 / 0.18);
      -webkit-backdrop-filter: blur(20px) saturate(180%);
      backdrop-filter: blur(20px) saturate(180%);
    }
    a { flex: 1 1 0; min-width: 0; display: grid; justify-items: center; align-content: center; gap: 1px; min-height: 3.35rem; border-radius: 99px; color: var(--ink); font-size: 0.72rem; font-weight: 600; line-height: 1.2; white-space: nowrap; }
    a[aria-current] { background: rgb(16 32 58 / 0.09); color: #0a57ae; font-weight: 700; }
    a:active svg { transform: scale(0.9); }
  }
  @media (prefers-reduced-transparency: reduce) { nav { background: #fff; } }
</style>
