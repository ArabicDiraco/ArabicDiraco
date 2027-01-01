<script lang="ts">
  import { onMount } from 'svelte';
  import type { CloudFile } from '$lib/server/cloudFiles';
  import { lang, t } from '$lib/i18n';
  import Icon from './Icon.svelte';
  import Pic from './Pic.svelte';
  import { size } from './size';
  import { fileUrl } from './what';

  type Shown = Pick<CloudFile, 'hash' | 'name' | 'ext' | 'fileType' | 'preview' | 'thumb' | 'sizeBytes' | 'updatedAt'>;

  /** Looks at one file, and swipes on to the next one in the list. */
  export let files: Shown[];
  export let hash: string;
  export let link = '';
  /** Can be saved. Off when the link counts downloads and the page has its own button for it. */
  export let ongo: (hash: string) => void;
  export let onclose: () => void;
  /** Opens the menu of this file. Visitors with a link don't have one. */
  export let onmenu: ((file: Shown) => void) | null = null;

  let dialog: HTMLDialogElement;
  let gone = false;
  let cannot = '';
  let text = '';
  let startX: number | null = null;
  let shift = 0;

  $: at = files.findIndex((f) => f.hash === hash);
  $: file = files[at];
  $: before = files[at - 1];
  $: after = files[at + 1];
  $: if (at < 0 && dialog) onclose();
  $: src = file ? fileUrl(file.hash, { link }) : '';
  $: small = file?.thumb ? `/api/telebey/cloud/thumb/${file.hash}?v=${Date.parse(file.updatedAt)}${link ? `&link=${link}` : ''}` : undefined;
  $: void read(file);

  const MOST_TEXT = 200_000;
  async function read(f: Shown | undefined) {
    text = '';
    if (f?.preview !== 'text' || typeof window === 'undefined') return;
    const res = await fetch(fileUrl(f.hash, { link }), { headers: { range: `bytes=0-${MOST_TEXT - 1}` } }).catch(() => null);
    if (!res?.ok) cannot = f.hash;
    else if (f.hash === hash) text = await res.text();
  }

  onMount(() => {
    dialog.showModal();
    return () => { gone = true; dialog.close(); };
  });

  function key(e: KeyboardEvent) {
    if ((e.target as HTMLElement).closest('video, audio')) return;
    const forward = $lang === 'ar' ? 'ArrowLeft' : 'ArrowRight';
    if (e.key === forward && after) ongo(after.hash);
    else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && e.key !== forward && before) ongo(before.hash);
  }

  const zoomed = () => (window.visualViewport?.scale ?? 1) > 1.05;
  function move(e: TouchEvent) {
    if (startX === null || e.touches.length > 1 || zoomed()) return void (startX = null, shift = 0);
    shift = e.touches[0].clientX - startX;
  }
  function up() {
    const forward = $lang === 'ar' ? shift > 60 : shift < -60;
    const back = $lang === 'ar' ? shift < -60 : shift > 60;
    startX = null;
    shift = 0;
    if (forward && after) ongo(after.hash);
    else if (back && before) ongo(before.hash);
  }
</script>

<svelte:window on:keydown={key} />

<dialog bind:this={dialog} aria-label={file?.name} on:close={() => !gone && onclose()}>
  {#if file}
    <header>
      <button type="button" class="round" aria-label={$t('Close')} on:click={() => dialog.close()}><Icon name="close" size={22} /></button>
      <div class="name"><strong dir="auto">{file.name}</strong><span>{size(file.sizeBytes)}{files.length > 1 ? ` · ${$t('{n} of {total}', { n: at + 1, total: files.length })}` : ''}</span></div>
      <a class="round" href={fileUrl(file.hash, { link, save: true })} aria-label={$t('Download')}><Icon name="download" size={22} /></a>
      {#if onmenu}<button type="button" class="round" aria-label={$t('More')} on:click={() => onmenu?.(file)}><Icon name="more" size={22} /></button>{/if}
    </header>

    <div
      class="stage" role="presentation" style:translate={shift ? `${shift}px 0` : undefined}
      on:touchstart|passive={(e) => (startX = e.touches.length === 1 && !(e.target instanceof HTMLMediaElement) ? e.touches[0].clientX : null)} on:touchmove|passive={move} on:touchend={up} on:touchcancel={up}
    >
      {#key file.hash}
        {#if cannot === file.hash || !file.preview}
          <div class="no">
            {#if small}<img src={small} alt="" />{:else}<Pic item={file} fill />{/if}
            <p>{$t('This can’t be shown here. Save it to look at it.')}</p>
            <a class="btn btn--white" href={fileUrl(file.hash, { link, save: true })}>{$t('Download')}</a>
          </div>
        {:else if file.preview === 'image'}
          <img class="big" {src} alt={file.name} style:background-image={small ? `url("${small}")` : undefined} draggable="false" on:error={() => (cannot = file.hash)} />
        {:else if file.preview === 'video'}
          <!-- svelte-ignore a11y_media_has_caption -->
          <video {src} poster={small} controls playsinline autoplay on:error={() => (cannot = file.hash)}></video>
        {:else if file.preview === 'audio'}
          <div class="no"><Pic item={file} fill /><audio {src} controls autoplay on:error={() => (cannot = file.hash)}></audio></div>
        {:else if file.preview === 'pdf'}
          <iframe {src} title={file.name}></iframe>
          <a class="btn btn--white open" href={src} target="_blank" rel="noopener">{$t('Open')}</a>
        {:else}
          <pre dir="auto">{text}</pre>
        {/if}
      {/key}
    </div>

    {#if before}<button type="button" class="round side" aria-label={$t('Previous')} on:click={() => ongo(before.hash)}><Icon name="back" /></button>{/if}
    {#if after}<button type="button" class="round side side--next" aria-label={$t('Next')} on:click={() => ongo(after.hash)}><Icon name="next" /></button>{/if}
  {/if}
</dialog>

<style>
  dialog { width: 100vw; max-width: none; height: 100dvh; max-height: none; margin: 0; padding: 0; border: 0; background: #0b1220; color: #fff; overflow: hidden; }
  dialog[open] { display: grid; grid-template-rows: auto minmax(0, 1fr); }
  :global(html:has(dialog[open])) { overflow: hidden; }
  header { z-index: 1; display: flex; align-items: center; gap: 0.5rem; padding: max(0.6rem, env(safe-area-inset-top)) 0.75rem 0.6rem; }
  .name { flex: 1; min-width: 0; display: grid; text-align: center; line-height: 1.25; }
  .name strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .name span { color: #b9c6da; font-size: 0.88rem; }
  .round { flex: none; display: grid; place-items: center; width: 2.75rem; height: 2.75rem; padding: 0; border: 0; border-radius: 50%; background: rgb(255 255 255 / 0.14); color: #fff; }
  .round:hover { background: rgb(255 255 255 / 0.26); }
  :focus-visible { outline-color: #fff; }
  .stage { position: relative; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); place-items: center; min-width: 0; min-height: 0; padding-bottom: env(safe-area-inset-bottom); }
  .big { max-width: 100%; max-height: 100%; min-height: 0; background: center / contain no-repeat; object-fit: contain; }
  img.big, video { width: 100%; height: 100%; object-fit: contain; }
  iframe { width: 100%; height: 100%; border: 0; background: #fff; }
  .open { display: none; }
  pre { align-self: stretch; justify-self: stretch; margin: 0; padding: 1.25rem; background: #fff; color: var(--ink); font-size: 0.95rem; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; overflow-y: auto; }
  .no { display: grid; justify-items: center; gap: 1.25rem; width: min(100%, 24rem); padding: 1.5rem; text-align: center; }
  .no :global(.pic) { height: 9rem; }
  .no img { max-height: 45dvh; border-radius: 14px; }
  .no .btn { border-radius: 99px; }
  audio { width: 100%; }
  .side { position: absolute; top: 50%; inset-inline-start: 1rem; margin-top: -1.4rem; }
  .side--next { inset-inline: auto 1rem; }
  @media (max-width: 760px) {
    /* Phones show only the first page of a PDF inside another page. */
    .open { display: inline-flex; position: absolute; bottom: max(1rem, env(safe-area-inset-bottom)); box-shadow: 0 6px 20px rgb(0 0 0 / 0.35); border-radius: 99px; }
  }
  @media (pointer: coarse) { .side { display: none; } }
</style>
