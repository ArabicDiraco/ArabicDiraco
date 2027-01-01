<script lang="ts">
  import Sticker from '$lib/components/Sticker.svelte';
  import { t } from '$lib/i18n/stores';

  /** What is wrong, told to the HomeNet desk; the phone app has the same form. */
  export let about: 'home' | 'member' | 'chat';
  export let id: string;

  const LABELS = { home: 'Report this home', member: 'Report this person', chat: 'Report this chat' };
  const REASONS = [
    'Fraud or a fake listing',
    'Wrong price or details',
    'Insults, hate or threats',
    'Sexual content',
    'Spam',
    'Something else'
  ];

  let dialog: HTMLDialogElement;
  let reason = '';
  let note = '';
  let problem = '';
  let busy = false;
  let sent = false;

  function open() {
    reason = note = problem = '';
    sent = false;
    dialog.showModal();
  }

  async function send() {
    if (!reason) {
      problem = $t('Choose what is wrong.');
      return;
    }
    busy = true;
    problem = '';
    const res = await fetch('/api/homenet/report', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ about, id, reason, note })
    }).catch(() => null);
    const answer = await res?.json().catch(() => null);
    busy = false;
    if (res?.ok) sent = true;
    else problem = answer?.error || $t('Check your internet connection and try again.');
  }
</script>

<button type="button" class="rp-open" on:click={open}>{$t(LABELS[about])}</button>

<!-- A click on the dark part around it closes it; the keyboard has Escape. -->
<!-- svelte-ignore a11y-click-events-have-key-events a11y-no-noninteractive-element-interactions -->
<dialog bind:this={dialog} class="rp" aria-label={$t(LABELS[about])} on:click|self={() => dialog.close()}>
  <div class="rp-in">
    {#if sent}
      <Sticker name="sent" size="84px" />
      <p class="rp-thanks" role="status">{$t('Thank you. We look at your report within 24 hours.')}</p>
      <button type="button" class="ad-btn" on:click={() => dialog.close()}>{$t('Close')}</button>
    {:else}
      <form on:submit|preventDefault={send}>
        <h2>{$t('What is wrong?')}</h2>
        <div class="rp-reasons">
          {#each REASONS as r}
            <label class="ad-chip" class:active={reason === r}>
              <input type="radio" name="reason-{id}" value={r} bind:group={reason} />{$t(r)}
            </label>
          {/each}
        </div>
        {#if about === 'chat'}<p class="rp-hint">{$t('Our desk can then read the latest messages of this chat.')}</p>{/if}
        <label class="rp-note">
          <span>{$t('Tell us more (optional)')}</span>
          <textarea class="ad-textarea" rows="3" maxlength="1000" bind:value={note}></textarea>
        </label>
        {#if problem}<p class="ad-alert ad-alert--error" role="alert">{problem}</p>{/if}
        <div class="hn-form-actions">
          <button class="ad-btn" disabled={busy}>{$t(busy ? 'Sending…' : 'Send report')}</button>
          <button type="button" class="ad-btn ad-btn--outline" on:click={() => dialog.close()}>{$t('Cancel')}</button>
        </div>
      </form>
    {/if}
  </div>
</dialog>

<style>
  .rp-open {
    padding: 0;
    border: none;
    background: none;
    color: var(--ad-muted);
    font-size: 0.84rem;
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }

  .rp-open:hover {
    color: var(--ad-ink);
  }

  .rp {
    width: min(30rem, calc(100vw - 2rem));
    max-height: calc(100dvh - 2rem);
    padding: 0;
    border: none;
    border-radius: 18px;
    background: #ffffff;
    color: var(--ad-text);
  }

  .rp::backdrop {
    background: rgba(18, 20, 23, 0.55);
  }

  .rp-in {
    display: grid;
    justify-items: center;
    gap: 1rem;
    padding: clamp(1.25rem, 5vw, 1.75rem);
  }

  .rp-in form {
    width: 100%;
  }

  h2 {
    font-size: 1.35rem;
  }

  .rp-reasons {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin: 1rem 0;
  }

  .rp-reasons input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  .rp-reasons label:focus-within {
    outline: 2px solid var(--hn-action);
    outline-offset: 2px;
  }

  .rp-hint {
    margin: 0 0 1rem;
    font-size: 0.86rem;
    line-height: 1.5;
    color: var(--ad-muted);
  }

  .rp-note {
    display: grid;
    gap: 0.35rem;
    font-size: 0.82rem;
    font-weight: 500;
    color: var(--ad-muted);
  }

  .rp .ad-alert {
    margin: 1rem 0 0;
  }

  .rp-thanks {
    margin: 0;
    line-height: 1.6;
    text-align: center;
  }
</style>
