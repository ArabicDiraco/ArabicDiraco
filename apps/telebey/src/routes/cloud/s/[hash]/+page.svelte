<script lang="ts">
  import { pushState, replaceState } from '$app/navigation';
  import { page } from '$app/stores';
  import { date, l, path, t } from '$lib/i18n';
  import Guest from '$lib/cloud/Guest.svelte';
  import Icon from '$lib/cloud/Icon.svelte';
  import Pic from '$lib/cloud/Pic.svelte';
  import Unlock from '$lib/cloud/Unlock.svelte';
  import Viewer from '$lib/cloud/Viewer.svelte';
  import { act } from '$lib/cloud/act';
  import { size } from '$lib/cloud/size';
  import { fileUrl, save, zipUrl } from '$lib/cloud/what';
  import type { PageData } from './$types';

  /** What somebody with a link sees: the file or the folder, and a button to save it. */
  export let data: PageData;

  $: ({ token, shared } = data);
  $: open = shared.state === 'open' ? shared : null;
  $: files = open ? (open.file ? [open.file] : open.files) : [];
  $: looking = ($page.state as App.PageState).file ?? '';
  $: root = open?.breadcrumbs[0];
  $: up = open?.breadcrumbs[open.breadcrumbs.length - 2];
  $: title = open?.breadcrumbs[open.breadcrumbs.length - 1]?.name ?? open?.name ?? '';

  /** What this visitor took since the page opened. Asking the server again would close the page while the last download still runs. */
  let taken = 0;
  $: left = open?.counted ? Math.max(0, (open.left ?? 0) - taken) : null;
  $: used = left === 0;
  $: facts = open
    ? [
        !open.file && open.files.length && $t('{n} files', { n: open.files.length }),
        (open.file || open.files.length) && size(open.sizeBytes),
        open.expiresAt && $t('until {day}', { day: $date(open.expiresAt) }),
        left !== null && $t('{n} downloads left', { n: left })
      ].filter(Boolean)
    : [];

  let busy = false;
  let good = '';
  let error = '';

  const inside = (hash: string) => $l(`/cloud/s/${token}${hash === root?.hash ? '' : `?folder=${hash}`}`);
  const look = (e: MouseEvent, hash: string) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    pushState('', { file: hash });
  };

  function take() {
    if (!open) return;
    taken++;
    save(open.file ? fileUrl(open.file.hash, { link: token, save: true }) : zipUrl([{ hash: open.folderHash, folder: true }], token));
  }
  async function keep() {
    if (!open) return;
    busy = true;
    good = error = '';
    const said = await act('save-to-drive', { itemType: open.type, hash: open.file?.hash ?? open.folderHash, link: token });
    busy = false;
    error = said.error;
    if (said.ok) { good = $t(String(said.body.message)); taken++; }
  }
</script>

<svelte:head>
  <title>{open ? title : $t('Shared with you')} | Telebey</title>
  <meta name="robots" content="noindex, nofollow" />
</svelte:head>

{#if open}
  <Guest title={title}>
    {#if open.file}
      {@const file = open.file}
      <div class="cl-card one">
        {#if file.preview}
          <a class="look" href={fileUrl(file.hash, { link: token })} aria-label={$t('Look at {name}', { name: file.name })} on:click={(e) => look(e, file.hash)}>
            {#if file.preview === 'image'}<img src={file.thumb && file.sizeBytes > 2_000_000 ? `/api/telebey/cloud/thumb/${file.hash}?v=${Date.parse(file.updatedAt)}&link=${token}` : fileUrl(file.hash, { link: token })} alt={file.name} />{:else}<Pic item={file} link={token} fill />{/if}
          </a>
        {:else}<div class="look"><Pic item={file} link={token} fill /></div>{/if}
      </div>
    {/if}
    <p class="cl-fine mid">
      {facts.join(' · ')}
    </p>

    {#if used && !good}<p class="alert alert--info" role="status">{$t('Your download has started. That was the last one.')}</p>
    {:else if open.file || open.files.length || open.folders.length}
      <div class="btn-row">
        <button type="button" class="btn" on:click={take}><Icon name="download" size={20} />{$t('Download')}</button>
        {#if data.user}<button type="button" class="btn btn--white" disabled={busy} on:click={keep}>{busy ? $t('One moment…') : $t('Save to my Cloud')}</button>
        {:else}<a class="btn btn--white" href={$l(`/login?next=${encodeURIComponent($path)}`)}>{$t('Save to my Cloud')}</a>{/if}
      </div>
    {/if}
    {#if good}<p class="alert alert--ok" role="status">{good} <a href={$l('/cloud')}>{$t('Open my Cloud')}</a></p>{/if}
    {#if error}<p class="alert alert--err" role="alert">{$t(error)}</p>{/if}

    {#if open.type === 'folder'}
      {#if up}<a class="up" href={inside(up.hash)} data-sveltekit-noscroll><Icon name="back" size={20} />{up.name}</a>{/if}
      {#if open.folders.length}
        <ul class="cl-card">
          {#each open.folders as f (f.hash)}
            <li class="cl-row"><a href={inside(f.hash)} data-sveltekit-noscroll><Pic item={{ hash: f.hash }} /><span class="grow" dir="auto">{f.name}<small>{f.itemCount ? $t('{n} items', { n: f.itemCount }) : $t('Empty')}</small></span><Icon name="next" size={20} /></a></li>
          {/each}
        </ul>
      {/if}
      {#if open.files.length}
        <ul class="cl-card">
          {#each open.files as f (f.hash)}
            <li class="cl-row">
              {#if f.preview}<a href={fileUrl(f.hash, { link: token })} on:click={(e) => look(e, f.hash)}><Pic item={f} link={token} /><span class="grow" dir="auto">{f.name}<small>{size(f.sizeBytes)}</small></span></a>
              {:else}<div class="flat"><Pic item={f} link={token} /><span class="grow" dir="auto">{f.name}<small>{size(f.sizeBytes)}</small></span></div>{/if}
              {#if !used}<a class="get" href={fileUrl(f.hash, { link: token, save: true })} aria-label={$t('Download {name}', { name: f.name })} on:click={() => taken++}><Icon name="download" size={22} /></a>{/if}
            </li>
          {/each}
        </ul>
      {:else if !open.folders.length}<p class="mid">{$t('This folder is empty.')}</p>{/if}
    {/if}
  </Guest>
  {#if looking}<Viewer {files} hash={looking} link={token} ongo={(hash) => replaceState('', { file: hash })} onclose={() => history.back()} />{/if}
{:else}
  <Unlock method="POST" path="/share/{token}/unlock" />
{/if}

<style>
  .mid { text-align: center; }
  .btn-row { flex-wrap: nowrap; justify-content: center; }
  .btn-row .btn { min-width: 0; padding-inline: clamp(0.8rem, 4vw, 1.4rem); }
  .one { padding: 0.5rem; }
  .look { display: grid; place-items: center; min-height: 11rem; border-radius: 16px; background: #f2f2f7; overflow: hidden; }
  .look img { width: 100%; max-height: 60vh; object-fit: contain; }
  .look > :global(.pic) { height: 8rem; }
  .cl-row { --inset: 4.85rem; padding: 0; gap: 0; }
  .cl-row > a:first-child, .flat { flex: 1; min-width: 0; display: flex; align-items: center; gap: 0.85rem; min-height: 4.2rem; padding: 0.55rem 1rem; color: inherit; }
  .grow { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .grow small { display: block; color: var(--muted); font-size: 0.92rem; }
  .cl-row > a:first-child > :global(svg:last-child) { color: #a9b4c4; }
  .get { flex: none; align-self: stretch; display: grid; place-items: center; width: 3.25rem; color: var(--deep); }
  .up { justify-self: start; display: flex; align-items: center; gap: 0.25rem; color: var(--deep); font-weight: 600; }
</style>
