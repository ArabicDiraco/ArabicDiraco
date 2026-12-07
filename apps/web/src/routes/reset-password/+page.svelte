<script lang="ts">
  import { enhance } from '$app/forms';
  import SeoHead from '$components/common/SeoHead.svelte';
  import PageBand from '$components/brand/PageBand.svelte';

  export let data;
  export let form;
  let isSubmitting = false;
</script>

<SeoHead title="Reset Password - Arabic Diraco" description="Set a new password for your Arabic Diraco account." noIndex={true} />

<PageBand title="Set a new password" backHref="/login" backLabel="Back to sign in" narrow />

<div class="ad-main ad-main--narrow">
  {#if form?.error}
    <div class="ad-alert ad-alert--error" role="alert">{form.error}</div>
  {/if}

  <p class="ad-lead">Choose a new password for your Arabic Diraco account.</p>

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
    <input type="hidden" name="token" value={data.token} />
    <input type="hidden" name="email" value={data.email} />

    <div class="ad-field">
      <label for="password">New password</label>
      <input type="password" id="password" name="password" class="ad-input" required autocomplete="new-password" placeholder="Min 8 characters" />
    </div>

    <div class="ad-actions">
      <button type="submit" class="ad-btn" disabled={isSubmitting}>
        {#if isSubmitting}<span class="ad-spinner" aria-hidden="true"></span>{/if}
        Update password
      </button>
    </div>
  </form>
</div>
