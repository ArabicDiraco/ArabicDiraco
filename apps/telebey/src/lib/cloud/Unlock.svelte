<script lang="ts">
  import { invalidateAll } from '$app/navigation';
  import { t } from '$lib/i18n';
  import Guest from './Guest.svelte';
  import { call } from './act';

  /** Asks for the password of a link or of a page for files. */
  export let method: 'PUT' | 'POST';
  export let path: string;

  let password = '';
  let error = '';
  let busy = false;

  async function open() {
    busy = true;
    const said = await call(method, path, { password });
    error = said.error;
    if (said.ok) await invalidateAll();
    busy = false;
  }
</script>

<Guest title={$t('This needs a password')} sticker="do-not-disturb">
  <form class="cl-card" on:submit|preventDefault={open}>
    <label class="field">{$t('Password')}<input class="input" type="password" bind:value={password} autocomplete="off" autocapitalize="off" maxlength="100" required aria-invalid={error ? 'true' : undefined} /></label>
    {#if error}<p class="alert alert--err" role="alert">{$t(error)}</p>{/if}
    <button class="btn btn--wide" disabled={busy || !password}>{busy ? $t('One moment…') : $t('Open')}</button>
    <p class="cl-fine">{$t('Whoever sent you this link knows the password.')}</p>
  </form>
</Guest>

<style>
  form { display: grid; gap: 1rem; padding: 1.25rem; }
  p { text-align: center; }
</style>
