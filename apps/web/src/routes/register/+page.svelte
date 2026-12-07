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
  title="Create an Account - Arabic Diraco"
  description="Join Arabic Diraco to follow creators, save articles, stream podcasts and audio, and read digital books."
  noIndex={true}
/>

<PageBand title="Create account" backHref="/login{redirectQuery}" backLabel="Back to sign in" narrow />

<div class="ad-main ad-main--narrow">
  {#if form?.error}
    <div class="ad-alert ad-alert--error" role="alert" aria-live="polite">{form.error}</div>
  {/if}

  <p class="ad-lead">Create your Arabic Diraco account to follow creators, save stories and build playlists.</p>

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
      <label for="username">Username</label>
      <input type="text" id="username" name="username" value={form?.username ?? ''} class="ad-input" required autocomplete="username" />
    </div>

    <div class="ad-field">
      <label for="displayName">Display name</label>
      <input type="text" id="displayName" name="displayName" value={form?.displayName ?? ''} class="ad-input" autocomplete="name" />
    </div>

    <div class="ad-field">
      <label for="email">Email address</label>
      <input type="email" id="email" name="email" value={form?.email ?? ''} class="ad-input" required autocomplete="email" />
    </div>

    <div class="ad-field">
      <label for="password">Password</label>
      <input type="password" id="password" name="password" class="ad-input" required autocomplete="new-password" placeholder="Min 8 characters" />
    </div>

    <div class="ad-actions">
      <button type="submit" class="ad-btn" disabled={isSubmitting} aria-busy={isSubmitting}>
        {#if isSubmitting}
          <span class="ad-spinner" aria-hidden="true"></span>
          <span>Creating account...</span>
        {:else}
          Create account
        {/if}
      </button>
    </div>
  </form>

  <p class="ad-meta">
    Already have an account?
    <a href="/login{redirectQuery}" class="ad-link">Sign in</a>
  </p>
</div>
