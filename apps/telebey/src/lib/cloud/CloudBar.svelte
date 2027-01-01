<script lang="ts">
  import { l, t, tx } from '$lib/i18n';
  import Icon, { type IconName } from './Icon.svelte';

  /** The glass bar at the bottom of phones, with a button beside it to add something. */
  export let at: string;
  export let unread = 0;
  export let onadd: () => void;

  const TABS: { view: string; href: string; icon: IconName; label: string; also: string[] }[] = [
    { view: 'all', href: '/cloud', icon: 'folder', label: tx('Files'), also: ['starred', 'recent', 'big', 'trash', 'asks'] },
    { view: 'photos', href: '/cloud?view=photos', icon: 'photo', label: tx('Photos'), also: [] },
    { view: 'shared', href: '/cloud?view=shared', icon: 'people', label: tx('Shared'), also: ['mine'] },
    { view: 'activity', href: '/cloud?view=activity', icon: 'bell', label: tx('Activity'), also: [] }
  ];
</script>

<div class="bar">
  <nav aria-label={$t('Telebey Cloud')}>
    {#each TABS as tab (tab.view)}
      {@const here = at === tab.view || tab.also.includes(at)}
      <a href={$l(tab.href)} aria-current={here ? 'page' : undefined}>
        <span class="pic"><Icon name={tab.icon} filled={here && tab.icon === 'folder'} />{#if tab.view === 'activity' && unread}<b>{unread > 9 ? '9+' : unread}<span class="sr-only">{$t('new')}</span></b>{/if}</span>
        {$t(tab.label)}
      </a>
    {/each}
  </nav>
  <button type="button" aria-label={$t('Add')} aria-haspopup="dialog" on:click={onadd}><Icon name="plus" size={28} /></button>
</div>

<style>
  .bar { display: none; }
  @media (max-width: 860px) {
    .bar { position: fixed; z-index: 40; inset-inline: 0.75rem; bottom: max(0.75rem, env(safe-area-inset-bottom)); display: flex; align-items: center; gap: 0.55rem; max-width: 30rem; margin-inline: auto; }
    nav, button { background: linear-gradient(rgb(255 255 255 / 0.84), rgb(255 255 255 / 0.7)); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.65), 0 0 0 0.5px rgb(16 32 58 / 0.14), 0 10px 32px rgb(16 32 58 / 0.18); -webkit-backdrop-filter: blur(20px) saturate(180%); backdrop-filter: blur(20px) saturate(180%); }
    nav { flex: 1; min-width: 0; display: flex; padding: 4px; border-radius: 99px; }
    a { flex: 1 1 0; min-width: 0; display: grid; justify-items: center; align-content: center; gap: 1px; min-height: 3.35rem; border-radius: 99px; color: var(--ink); font-size: 0.72rem; font-weight: 600; line-height: 1.2; white-space: nowrap; }
    a[aria-current] { background: rgb(16 32 58 / 0.09); color: #0a57ae; font-weight: 700; }
    .pic { position: relative; }
    b { position: absolute; top: -0.35rem; inset-inline-start: 0.95rem; min-width: 1.1rem; padding: 0 0.25rem; border-radius: 99px; background: #d92d20; color: #fff; font-size: 0.68rem; line-height: 1.1rem; text-align: center; }
    button { flex: none; display: grid; place-items: center; width: 3.85rem; height: 3.85rem; padding: 0; border: 0; border-radius: 50%; color: var(--deep); }
    button:active, a:active :global(svg) { transform: scale(0.93); }
  }
  @media (prefers-reduced-transparency: reduce) { nav, button { background: #fff !important; } }
</style>
