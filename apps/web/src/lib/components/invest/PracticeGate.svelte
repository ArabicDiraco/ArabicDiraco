<script lang="ts">
  import { enhance } from '$app/forms';
  import { accessText, type PracticeAccess } from '$lib/invest/access';

  /** Every state except `ready`: the page shows the account or ticket itself then. */
  export let access: PracticeAccess;
  /** Where sign-in returns to. */
  export let returnTo: string;
  /** Smaller panel for the order ticket on an instrument page. */
  export let compact = false;

  let opening = false;
  let failure = '';

  $: text = access.state === 'no-api' ? accessText(access.note) : null;
  $: back = encodeURIComponent(returnTo);
</script>

<div class="gate" class:compact>
  {#if access.state === 'signed-out'}
    <h3>Sign in to practise</h3>
    <p>Sign in with your DIRACO account to open a practice account. It holds practice money only: nothing is real and nothing can be paid out.</p>
    <a class="ad-btn ad-btn--auto" href="/login?redirectTo={back}">Sign in</a>
  {:else if access.state === 'no-api' && text}
    <h3>{text.title}</h3>
    <p>{text.body}</p>
    {#if text.signIn}<a class="ad-btn ad-btn--auto" href="/auth/login?renew=1&redirectTo={back}">Sign in again</a>{/if}
  {:else if access.state === 'no-account'}
    <h3>Open a practice account</h3>
    <p>It starts empty. Add practice money, then buy and sell at simulated prices. No real money, no real orders.</p>
    {#if failure}<p class="ad-alert ad-alert--error" role="alert">{failure}</p>{/if}
    <form
      method="POST"
      action="/invest/account?/open"
      use:enhance={() => {
        opening = true;
        failure = '';
        return async ({ result, update }) => {
          opening = false;
          if (result.type === 'failure') failure = String(result.data?.message ?? 'That did not work right now.');
          else if (result.type === 'redirect' || result.type === 'success') await update({ reset: false, invalidateAll: true });
          else await update();
        };
      }}
    >
      <button class="ad-btn ad-btn--auto" disabled={opening}>{opening ? 'Opening…' : 'Open practice account'}</button>
    </form>
  {/if}
</div>

<style>
  .gate {
    display: grid;
    justify-items: start;
    gap: 0.75rem;
    padding: 1.5rem;
    border-radius: 1rem;
    background: var(--ad-band);
  }

  .gate.compact {
    padding: 1.25rem;
  }

  h3 {
    margin: 0;
    font-size: 1.1rem;
    color: var(--ad-navy);
  }

  p {
    margin: 0;
    line-height: 1.6;
    color: var(--ad-text);
  }

  .ad-alert {
    margin: 0;
  }
</style>
