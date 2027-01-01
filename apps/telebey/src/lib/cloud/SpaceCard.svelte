<script lang="ts">
  import type { CloudSpace } from '$lib/server/cloudFiles';
  import { t } from '$lib/i18n';
  import { size } from './size';

  /** The one yellow card: how much room is left. Like the card of a line in the app. */
  export let space: CloudSpace;
  export let onopen: () => void;

  $: left = Math.max(0, space.quotaBytes - space.usedBytes);
  $: part = Math.min(100, (space.usedBytes / space.quotaBytes) * 100);
  $: nearly = part >= 90;
</script>

<button type="button" class="card sim-shape" on:click={onopen}>
  <span class="of">{$t('Telebey Cloud')}</span>
  <span class="mid">
    <span><strong>{size(left)}</strong><span>{$t('left of {size}', { size: size(space.quotaBytes) })}</span></span>
    <img src={nearly ? '/stickers/one-percent.svg' : '/brand/bey-cloud.svg'} alt="" width="104" height="93" />
  </span>
  <span class="bar"><i style:width="{Math.max(part, part ? 1.5 : 0)}%"></i></span>
  <span class="foot"><span>{$t('{n} files', { n: space.fileCount })}</span><span>{nearly ? $t('Make room') : $t('Your space')}</span></span>
</button>

<style>
  .card { --notch: 34px; display: grid; gap: 0.35rem; width: 100%; padding: 1.15rem 1.25rem 1.1rem; border: 0; background: var(--yellow); color: var(--ink); text-align: start; line-height: 1.3; }
  .of { font-weight: 700; }
  .mid { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
  .mid > span { display: grid; }
  strong { font-family: var(--font-display); font-size: 2.6rem; font-weight: 800; line-height: 1.05; letter-spacing: -0.02em; white-space: nowrap; }
  img { flex: none; width: 6.5rem; height: 5.8rem; margin-block: -0.4rem; object-fit: contain; }
  .bar { display: block; height: 7px; margin-top: 0.35rem; border-radius: 99px; background: rgb(16 32 58 / 0.16); overflow: hidden; }
  .bar i { display: block; height: 100%; border-radius: 99px; background: var(--ink); }
  .foot { display: flex; justify-content: space-between; gap: 1rem; margin-top: 0.15rem; font-size: 0.94rem; }
  .foot span:last-child { font-weight: 700; text-decoration: underline; text-underline-offset: 3px; }
</style>
