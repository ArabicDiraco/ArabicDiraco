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

<PageBand title="Create your account" subtitle="Join the open media platform." narrow />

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
      <input type="password" id="password" name="password" class="ad-input" required autocomplete="new-password" aria-describedby="password-hint" />
      <span id="password-hint" class="ad-hint">At least 8 characters</span>
    </div>

    <div class="ad-actions">
      <button type="submit" class="ad-btn" disabled={isSubmitting}>
        {#if isSubmitting}<span class="ad-spinner" aria-hidden="true"></span>{/if}
        Create account
      </button>
      <a href="/login{redirectQuery}" class="ad-link">I already have an account</a>
    </div>
  </form>
</div>
