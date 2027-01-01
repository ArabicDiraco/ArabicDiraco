<script lang="ts">
  import type { CloudSpace } from '$lib/server/cloudFiles';
  import { l, t } from '$lib/i18n';
  import Icon from './Icon.svelte';
  import Sheet from './Sheet.svelte';
  import { size } from './size';

  /** What takes up the space, and how to get some back. */
  export let space: CloudSpace;
  export let onempty: () => void;
  export let onclose: () => void;

  $: files = Math.max(0, space.usedBytes - space.versionBytes - space.trashBytes);
  $: part = (n: number) => `${Math.min(100, (n / space.quotaBytes) * 100)}%`;
</script>

<Sheet title={$t('Your space')} {onclose}>
  <div class="cl-card top">
    <strong>{$t('{size} left', { size: size(space.quotaBytes - space.usedBytes) })}</strong>
    <span class="cl-fine">{$t('of {size}', { size: size(space.quotaBytes) })}</span>
    <div class="bar"><i style:width={part(files)}></i><i class="old" style:width={part(space.versionBytes)}></i><i class="bin" style:width={part(space.trashBytes)}></i></div>
  </div>
  <div class="cl-card">
    <a class="cl-row" href={$l('/cloud?view=big')} on:click={onclose}><b></b><span class="grow">{$t('Files')}<small>{$t('See the biggest ones')}</small></span><span class="side">{size(files)}</span><Icon name="next" size={20} /></a>
    <div class="cl-row"><b class="old"></b><span class="grow">{$t('Older versions')}</span><span class="side">{size(space.versionBytes)}</span></div>
    <a class="cl-row" href={$l('/cloud?view=trash')} on:click={onclose}><b class="bin"></b><span class="grow">{$t('Trash')}</span><span class="side">{size(space.trashBytes)}</span><Icon name="next" size={20} /></a>
  </div>
  {#if space.trashCount}<button type="button" class="btn btn--white" on:click={onempty}>{$t('Empty the trash')}</button>{/if}
  <p class="cl-fine">{$t('One file can be {size} at most.', { size: size(space.maxFileBytes) })}</p>
</Sheet>

<style>
  .top { display: grid; padding: 1rem 1.1rem 1.2rem; }
  .top strong { font-size: 1.6rem; line-height: 1.2; }
  .bar { display: flex; gap: 2px; height: 10px; margin-top: 0.9rem; border-radius: 99px; background: #e2e6ed; overflow: hidden; }
  .bar i { height: 100%; background: var(--deep); }
  .cl-row { --inset: 2.45rem; }
  .cl-row b { flex: none; width: 0.75rem; height: 0.75rem; border-radius: 4px; background: var(--deep); }
  .bar .old, .cl-row .old { background: var(--yellow); }
  .bar .bin, .cl-row .bin { background: var(--coral); }
</style>
