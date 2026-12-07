<script lang="ts">
  import { enhance } from '$app/forms';
  import SeoHead from '$components/common/SeoHead.svelte';
  import PageBand from '$components/brand/PageBand.svelte';

  export let data;
  export let form;

  let isSubmitting = false;
  $: redirectQuery = data.redirectTo ? `?redirectTo=${encodeURIComponent(data.redirectTo)}` : '';
</script>

<SeoHead
  title="Sign In - Arabic Diraco"
  description="Sign in to your Arabic Diraco account to access personalized news, saved playlists, podcasts, and books."
  noIndex={true}
/>

<PageBand title="Sign in" subtitle="Sign in to your account to continue." narrow />

<div class="ad-main ad-main--narrow">
  {#if form?.error}
    <div class="ad-alert ad-alert--error" role="alert">{form.error}</div>
  {/if}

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

    <div class="ad-field">
      <div class="ad-field-row">
        <label for="password">Password</label>
        <a href="/forgot-password" class="ad-link small">Forgot password?</a>
      </div>
      <input type="password" id="password" name="password" class="ad-input" required autocomplete="current-password" />
    </div>

    <div class="ad-actions">
      <button type="submit" class="ad-btn" disabled={isSubmitting}>
        {#if isSubmitting}<span class="ad-spinner" aria-hidden="true"></span>{/if}
        Sign in
      </button>
      <a href="/register{redirectQuery}" class="ad-link">Create an account</a>
    </div>
  </form>
</div>

<style>
  .small {
    font-size: 0.8125rem;
  }
</style>
