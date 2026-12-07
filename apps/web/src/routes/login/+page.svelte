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

<PageBand title="Sign in" narrow />

<div class="ad-main ad-main--narrow">
  {#if form?.error}
    <div class="ad-alert ad-alert--error" role="alert" aria-live="polite">{form.error}</div>
  {/if}

  <p class="ad-lead">Enter the email address and password you use with Arabic Diraco.</p>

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
      <label for="password">Password</label>
      <input type="password" id="password" name="password" class="ad-input" required autocomplete="current-password" />
    </div>

    <div class="ad-actions">
      <button type="submit" class="ad-btn" disabled={isSubmitting} aria-busy={isSubmitting}>
        {#if isSubmitting}
          <span class="ad-spinner" aria-hidden="true"></span>
          <span>Signing in...</span>
        {:else}
          Sign in
        {/if}
      </button>
      <a href="/forgot-password" class="ad-link">Forgot password?</a>
    </div>
  </form>

  <p class="ad-meta">
    Don't have an account?
    <a href="/register{redirectQuery}" class="ad-link">Sign up</a>
  </p>
</div>
