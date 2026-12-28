<script lang="ts">
  import { enhance } from '$app/forms';

  /** A form with name, email and message, for a page whose action uses `takeMessage`. Its own fields go in the slot. */

  /** The page's action, for example `?/request`. */
  export let action: string;
  /** What the page got back; only the answer with this `topic` is shown here. */
  export let form: { topic?: string; sent?: boolean; reference?: string; error?: string; values?: Record<string, string> } | null | undefined;
  export let topic: string;
  export let messageLabel = 'Your message';
  export let placeholder = '';
  export let messageRequired = true;
  export let askPhone = true;
  export let submitLabel = 'Send';

  let busy = false;
  let more = false;

  $: mine = form?.topic === topic ? form : null;
  $: values = mine?.values ?? {};
</script>

{#if mine?.sent && !more}
  <div class="sent" role="status">
    <h3>Thank you, your message is saved</h3>
    <p>
      Your number is <strong>{mine.reference}</strong>. Mention it if you write to us about this again. We answer to the email
      address you filled in.
    </p>
    <button type="button" class="ad-btn ad-btn--outline ad-btn--auto" on:click={() => (more = true)}>Send another message</button>
  </div>
{:else}
  <form
    method="POST"
    {action}
    class="ad-form"
    use:enhance={() => {
      busy = true;
      return async ({ result, update }) => {
        // Keep what someone typed when it didn't work.
        await update({ reset: result.type === 'success', invalidateAll: false });
        busy = false;
        more = false;
      };
    }}
  >
    {#if mine?.error}<p class="ad-alert ad-alert--error" role="alert">{mine.error}</p>{/if}

    <slot {values} />

    <div class="pair">
      <label class="ad-field">
        <span>Name</span>
        <input class="ad-input" name="name" autocomplete="name" maxlength="100" required value={values.name ?? ''} />
      </label>
      <label class="ad-field">
        <span>Email</span>
        <input class="ad-input" type="email" name="email" autocomplete="email" maxlength="200" required value={values.email ?? ''} />
      </label>
    </div>
    {#if askPhone}
      <label class="ad-field">
        <span>Phone, if you want to be called</span>
        <input class="ad-input" type="tel" name="phone" autocomplete="tel" maxlength="40" value={values.phone ?? ''} />
      </label>
    {/if}
    <label class="ad-field">
      <span>{messageLabel}</span>
      <textarea class="ad-input" name="message" rows="5" maxlength="4000" required={messageRequired} {placeholder} value={values.message ?? ''}></textarea>
    </label>
    <label class="trap" aria-hidden="true">
      Leave this empty
      <input name="website" tabindex="-1" autocomplete="off" />
    </label>

    <button class="ad-btn ad-btn--auto" disabled={busy}>{busy ? 'Sending…' : submitLabel}</button>
    <p class="ad-hint">We use what you fill in only to answer you. <a href="/privacy">How we handle your data</a></p>
  </form>
{/if}

<style>
  form {
    align-items: stretch;
  }

  .ad-btn {
    align-self: flex-start;
  }

  .ad-alert {
    margin: 0;
  }

  .pair {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1rem;
  }

  textarea {
    resize: vertical;
    min-height: 7rem;
  }

  .trap {
    position: absolute;
    left: -100vw;
    width: 1px;
    height: 1px;
    overflow: hidden;
  }

  .ad-hint {
    margin: 0;
    font-size: 0.8125rem;
  }

  .ad-hint a {
    color: inherit;
    text-decoration: underline;
  }

  .sent {
    display: grid;
    justify-items: start;
    gap: 0.75rem;
    padding: 1.5rem;
    border-radius: 1rem;
    background: var(--ad-success-bg);
  }

  .sent h3 {
    margin: 0;
    font-size: 1.125rem;
  }

  .sent p {
    margin: 0;
    line-height: 1.6;
  }

  @media (max-width: 640px) {
    .pair {
      grid-template-columns: 1fr;
    }

    .ad-btn {
      width: 100%;
    }
  }
</style>
