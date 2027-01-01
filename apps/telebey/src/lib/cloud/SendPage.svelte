<script lang="ts">
  import { onMount } from 'svelte';
  import { t } from '$lib/i18n';
  import GoingList from './GoingList.svelte';
  import Icon from './Icon.svelte';
  import { keepAwake } from './awake';
  import { dropped, isJunk, makeSender, picked, progress } from './send';
  import { size } from './size';
  import './cloud.css';

  /** What a phone with a code and somebody who was asked for files see: pick, and it goes. */
  export let headers: Record<string, string>;
  export let accept: string;
  export let maxFileBytes: number;
  /** Who it comes from, for the owner. */
  export let from: () => string = () => '';
  /** It can end while the page is open. */
  export let ended = '';

  const sender = makeSender({ headers, from: () => from() });
  const { list } = sender;
  let photos: HTMLInputElement;
  let camera: HTMLInputElement;
  let anything: HTMLInputElement;
  let awake: ((on: boolean) => void) | null = null;
  let finger = false;
  let over = false;

  $: at = progress($list);
  $: awake?.(at.left > 0);
  $: total = $list.filter((g) => g.state !== 'stopped').length;

  const add = (files: File[]) => sender.add(files.filter((f) => !isJunk(f)));
  function took(e: Event & { currentTarget: HTMLInputElement }) {
    add(picked(e.currentTarget.files!).map((p) => p.file));
    e.currentTarget.value = '';
  }
  async function drop(e: DragEvent) {
    over = false;
    if (e.dataTransfer && !ended) add((await dropped(e.dataTransfer)).map((p) => p.file));
  }

  onMount(() => {
    awake = keepAwake();
    finger = matchMedia('(pointer: coarse)').matches;
    return () => awake?.(false);
  });
</script>

<svelte:window on:beforeunload={(e) => { if (at.left) e.preventDefault(); }} on:dragover|preventDefault={() => (over = true)} on:dragleave={(e) => { if (!e.relatedTarget) over = false; }} on:drop|preventDefault={drop} />

<input type="file" hidden multiple accept="image/*,video/*" bind:this={photos} on:change={took} />
<input type="file" hidden accept="image/*" capture="environment" bind:this={camera} on:change={took} />
<input type="file" hidden multiple {accept} bind:this={anything} on:change={took} />

{#if ended}
  <p class="alert alert--info" role="status">{$t(ended)}</p>
{:else}
  <div class="cl-card pick" class:over>
    <button type="button" class="big" on:click={() => photos.click()}><Icon name="photo" size={34} />{$t('Choose photos and videos')}</button>
    <div class="two">
      {#if finger}<button type="button" on:click={() => camera.click()}><Icon name="camera" />{$t('Take a photo')}</button>{/if}
      <button type="button" on:click={() => anything.click()}><Icon name="file" />{$t('Choose files')}</button>
    </div>
  </div>
  <p class="cl-fine mid">{finger ? '' : $t('You can also drag them onto this page.')} {$t('One file can be {size} at most.', { size: size(maxFileBytes) })}</p>
{/if}

{#if $list.length}
  <div class="state" class:done={!at.left && !at.failed}>
    <h2 role="status">
      {#if at.left}{at.stuck ? $t('No connection. It goes on by itself.') : $t('Sending {n} of {total}', { n: Math.min(total, at.done + at.failed + 1), total })}
      {:else if at.failed}{$t('{n} files didn’t go', { n: at.failed })}
      {:else}<Icon name="check" size={22} />{$t('Everything is in')}{/if}
    </h2>
    {#if at.left}<div class="cl-bar" aria-hidden="true"><i style:width="{at.part * 100}%"></i></div><p class="cl-fine">{$t('Keep this page open until it’s done.')}</p>{/if}
  </div>
  <GoingList {sender} />
{/if}

<style>
  .pick { display: grid; }
  .over { outline: 4px dashed var(--deep); outline-offset: -4px; }
  .pick button { display: flex; align-items: center; justify-content: center; gap: 0.6rem; min-height: 3.6rem; padding: 0.5rem 0.75rem; border: 0; background: none; color: var(--deep); font-weight: 700; line-height: 1.25; }
  .pick button:hover { background: #f8f9fb; }
  .pick .big { flex-direction: column; min-height: 10.5rem; background: var(--deep); color: #fff; font-size: 1.3rem; }
  .pick .big:hover { background: #05417f; }
  .two { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); }
  .two button + button { border-inline-start: 1px solid var(--hair); }
  .mid { text-align: center; }
  .state { display: grid; gap: 0.45rem; padding-inline: 0.25rem; }
  .state h2 { display: flex; align-items: center; gap: 0.4rem; color: var(--ink); font-size: 1.2rem; }
  .done h2 { color: var(--ok); }
</style>
