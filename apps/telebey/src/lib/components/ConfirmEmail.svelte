<script lang="ts">
  import { invalidateAll } from '$app/navigation';
  import { l, t } from '$lib/i18n';

  export let email: string;
  export let sure: boolean;
  /** We can mail a code to it. */
  export let canConfirm: boolean;

  let sent = false;
  let code = '';
  let busy = false;
  let error = '';
  let field: HTMLInputElement | undefined;

  async function ask(body: Record<string, string>): Promise<boolean> {
    busy = true;
    error = '';
    try {
      const res = await fetch('/api/telebey/email', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      if (!res.ok) error = (await res.json().catch(() => null))?.error ?? 'That didn’t work. Try again.';
    } catch {
      error = 'You seem to be offline. Check your connection and try again.';
    }
    busy = false;
    return !error;
  }

  async function send() {
    code = '';
    if (!(await ask({ action: 'send' }))) return;
    sent = true;
    setTimeout(() => field?.focus());
  }
  async function check() {
    if (await ask({ action: 'check', code })) await invalidateAll();
  }
</script>

<div class="panel" id="email">
  <h2>{$t('Your email address')}</h2>
  {#if sure}
    <p class="muted">{$t('{email} is yours for sure. What others share with it is for you.', { email })}</p>
  {:else if canConfirm}
    <p class="muted">{$t('Is {email} yours? We mail you a code to be sure. After that you see what others share with this address, and you can share with them.', { email })}</p>
    {#if error}<p class="alert alert--err" role="alert">{$t(error)}</p>{/if}
    {#if sent}
      <form on:submit|preventDefault={check}>
        <label class="field">{$t('Code from the email')}
          <input class="input" bind:this={field} bind:value={code} inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="123456" required />
        </label>
        <div class="btn-row">
          <button class="btn btn--small" disabled={busy || code.replace(/\D/g, '').length !== 6}>{$t('Confirm')}</button>
          <button type="button" class="btn btn--soft btn--small" disabled={busy} on:click={send}>{$t('Send a new code')}</button>
        </div>
      </form>
    {:else}
      <button type="button" class="btn btn--small" disabled={busy} on:click={send}>{$t('Send me a code')}</button>
    {/if}
  {:else}
    <p class="muted">{email ? $t('We can’t be sure yet that {email} is yours, so what others share with it stays hidden. Message support for help.', { email }) : $t('Your account has no email address, so others can’t share with you. They can still send you a link.')}</p>
    {#if email}<a class="btn btn--soft btn--small" href={$l('/mail')}>{$t('Message support')}</a>{/if}
  {/if}
</div>

<style>
  .muted { margin: 0.6rem 0; }
  form { display: grid; gap: 1rem; max-width: 20rem; margin-top: 1rem; }
  .input { font-variant-numeric: tabular-nums; letter-spacing: 0.15em; }
</style>
