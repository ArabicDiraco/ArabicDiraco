<script lang="ts">
  import { t } from '$lib/i18n';
  import GoingList from './GoingList.svelte';
  import Icon from './Icon.svelte';
  import { progress, type Sender } from './send';
  import Sheet from './Sheet.svelte';

  /** One line above the bar while files are on their way. A tap shows them all. */
  export let sender: Sender;
  const { list } = sender;
  let open = false;

  $: at = progress($list);
  $: total = $list.filter((g) => g.state !== 'stopped').length;
  $: line = at.left
    ? at.stuck ? $t('No connection. It goes on by itself.') : $t('Sending {n} of {total}', { n: Math.min(total, at.done + at.failed + 1), total })
    : at.failed ? $t('{n} files didn’t go', { n: at.failed }) : $t('Everything is in');
</script>

{#if $list.length}
  <div class="card" class:bad={!at.left && at.failed}>
    <button type="button" class="line" aria-haspopup="dialog" on:click={() => (open = true)}>
      <span role="status">{line}</span>
      {#if at.left}<span class="cl-bar" aria-hidden="true"><i style:width="{at.part * 100}%"></i></span>{/if}
    </button>
    {#if !at.left}<button type="button" class="off" aria-label={$t('Clear the list')} on:click={() => sender.clear()}><Icon name="close" size={20} /></button>{/if}
  </div>
{/if}
{#if open}
  <Sheet title={$t('Files on their way')} onclose={() => (open = false)}>
    <GoingList {sender} />
    {#if !at.left}<button type="button" class="btn btn--white" on:click={() => { open = false; sender.clear(); }}>{$t('Clear the list')}</button>{/if}
  </Sheet>
{/if}

<style>
  .card { position: fixed; z-index: 39; inset-inline-end: 1.5rem; bottom: 1.5rem; display: flex; align-items: center; width: min(21rem, calc(100vw - 1.5rem)); border-radius: 22px; background: var(--ink); color: #fff; box-shadow: 0 10px 32px rgb(16 32 58 / 0.3); }
  .bad { background: var(--error); }
  .line { flex: 1; min-width: 0; display: grid; gap: 0.5rem; padding: 0.85rem 1.15rem; border: 0; background: none; color: inherit; font-weight: 600; text-align: start; }
  .cl-bar { background: rgb(255 255 255 / 0.25); }
  .cl-bar > i { background: var(--yellow); }
  .off { flex: none; display: grid; place-items: center; width: 3rem; height: 3rem; padding: 0; border: 0; background: none; color: inherit; }
  @media (max-width: 860px) {
    .card { inset-inline: 0.75rem; bottom: calc(max(0.75rem, env(safe-area-inset-bottom)) + 4.35rem); width: auto; max-width: 27rem; margin-inline: auto; }
  }
</style>
