<script lang="ts">
  import { enhance } from '$app/forms';
  import SeoHead from '$components/common/SeoHead.svelte';
  import PageBand from '$components/brand/PageBand.svelte';

  export let form;
  let isSubmitting = false;
</script>

<SeoHead title="Forgot Password - Arabic Diraco" description="Reset your Arabic Diraco account password." noIndex={true} />

<PageBand title="Reset your password" backHref="/login" backLabel="Back to sign in" narrow />

<div class="ad-main ad-main--narrow">
  {#if form?.success}
    <div class="ad-alert ad-alert--success" role="status">{form.message}</div>
    <div class="ad-actions">
      <a href="/login" class="ad-btn">Return to sign in</a>
    </div>
  {:else}
    {#if form?.error}
      <div class="ad-alert ad-alert--error" role="alert">{form.error}</div>
    {/if}

    <p class="ad-lead">Enter your email and we'll send you a recovery link.</p>

    <form
      method="POST"
      class="ad-form"
      use:enhance={() => {
        isSubmitting = true;
        return async ({ update }) => {
          isSubmitting = false;
          await update();
        };
      }}
    >
      <div class="ad-field">
        <label for="email">Email address</label>
        <input type="email" id="email" name="email" value={form?.email ?? ''} class="ad-input" required autocomplete="email" />
      </div>

      <div class="ad-actions">
        <button type="submit" class="ad-btn" disabled={isSubmitting}>
          {#if isSubmitting}<span class="ad-spinner" aria-hidden="true"></span>{/if}
          Send reset link
        </button>
        <a href="/login" class="ad-link">Cancel</a>
      </div>
    </form>
  {/if}
</div>
