<script lang="ts">
  import type { CloudFileRequest } from '$lib/server/cloudDropbox';
  import type { CloudFolderNode } from '$lib/server/cloudStore';
  import { t } from '$lib/i18n';
  import { call } from './act';
  import Sheet from './Sheet.svelte';
  import { inOrder } from './what';

  /** Makes a page where others can send files, without an account and without seeing yours. */
  export let tree: CloudFolderNode[];
  export let folderHash = '';
  export let ondone: (request: CloudFileRequest) => void;
  export let onclose: () => void;

  let title = '';
  let description = '';
  let shownName = '';
  let deadline = '';
  let password = '';
  let to = folderHash || 'new';
  let error = '';
  let busy = false;
  const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);

  async function make() {
    if (busy) return;
    busy = true;
    error = '';
    let folder = to;
    if (to === 'new') {
      const made = await call('POST', '/folders', { name: title, parentHash: '0' });
      if (!made.ok) { error = made.error; busy = false; return; }
      folder = made.body.folder.hash;
      // Stays when the next step fails, so a second try doesn't make another folder.
      to = folder;
      tree = [...tree, made.body.folder];
    }
    const said = await call('POST', '/requests', { title, description, shownName, folderHash: folder, password, deadline: deadline ? new Date(`${deadline}T23:59:59`).toISOString() : null });
    busy = false;
    error = said.error;
    if (said.ok) ondone(said.body.request);
  }
</script>

<Sheet title={$t('Ask for files')} {onclose}>
  <p class="cl-fine">{$t('You get a page to send to others. They pick their files there and you get them here. They don’t need an account and can’t see yours.')}</p>
  <form class="stack" on:submit|preventDefault={make}>
    <label class="field">{$t('What do you need?')}<input class="input" bind:value={title} dir="auto" maxlength="100" placeholder={$t('Such as “Photos of the wedding”')} required /></label>
    <label class="field">{$t('Where should it go?')}
      <select class="input" bind:value={to}>
        <option value="new">{$t('A new folder with that name')}</option>
        {#each inOrder(tree) as f (f.hash)}<option value={f.hash}>{'\u2003'.repeat(f.depth)}{f.name}</option>{/each}
      </select>
    </label>
    <details>
      <summary>{$t('Your name, a note, a last day or a password')}</summary>
      <div class="stack">
        <label class="field">{$t('Your name on the page')}<input class="input" bind:value={shownName} dir="auto" maxlength="60" autocomplete="name" /><small>{$t('Leave it empty and nobody sees whose page it is.')}</small></label>
        <label class="field">{$t('Note')}<textarea class="input" bind:value={description} dir="auto" maxlength="400" rows="2"></textarea></label>
        <label class="field">{$t('Last day')}<input class="input" type="date" bind:value={deadline} min={tomorrow} /></label>
        <label class="field">{$t('Password')}<input class="input" bind:value={password} minlength="6" maxlength="100" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder={$t('At least 6 characters')} /></label>
      </div>
    </details>
    {#if error}<p class="alert alert--err" role="alert">{$t(error)}</p>{/if}
    <button class="btn btn--wide" disabled={busy || !title.trim()}>{busy ? $t('One moment…') : $t('Make the page')}</button>
  </form>
</Sheet>

<style>
  summary { padding: 0.35rem 0; color: var(--deep); font-weight: 600; cursor: pointer; }
  details .stack { padding-top: 0.75rem; }
</style>
