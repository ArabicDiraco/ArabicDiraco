<script lang="ts">
  import { enhance } from '$app/forms';
  import SeoHead from '$components/common/SeoHead.svelte';
  import Button from '$components/common/Button.svelte';

  export let data;
  export let form;
  let isSubmitting = false;
</script>

<SeoHead title="Reset Password - Arabic Diraco" description="Set a new password for your Arabic Diraco account." noIndex={true} />

<div class="auth-container">
  <div class="auth-card">
    <div class="auth-header">
      <h1 class="auth-title">Set new password</h1>
      <p class="auth-subtitle">Enter your new password below</p>
    </div>

    {#if form?.error}
      <div class="alert alert-error" role="alert">
        <span>{form.error}</span>
      </div>
    {/if}

    <form method="POST" class="auth-form" use:enhance={() => {
      isSubmitting = true;
      return async ({ update }) => {
        isSubmitting = false;
        await update();
      };
    }}>
      <input type="hidden" name="token" value={data.token} />
      <input type="hidden" name="email" value={data.email} />

      <div class="form-group">
        <label for="password" class="form-label">New Password</label>
        <input
          type="password"
          id="password"
          name="password"
          class="form-input"
          placeholder="At least 8 characters"
          required
          autocomplete="new-password"
        />
      </div>

      <Button type="submit" variant="primary" fullWidth={true} loading={isSubmitting}>
        Update Password
      </Button>
    </form>
  </div>
</div>

<style>
  .auth-container {
    display: flex;
    justify-content: center;
    align-items: center;
    min-height: calc(100vh - var(--header-height) - 8rem);
    padding: 2rem 1rem;
  }
  .auth-card {
    width: 100%;
    max-width: 420px;
    background: var(--bg-card);
    border: 1px solid var(--border-color);
    border-radius: var(--radius-xl);
    padding: 2.5rem;
    box-shadow: var(--shadow-lg);
  }
  .auth-header {
    text-align: center;
    margin-bottom: 2rem;
  }
  .auth-title {
    font-size: 1.75rem;
    font-weight: 800;
    color: var(--text-primary);
    margin-bottom: 0.5rem;
  }
  .auth-subtitle {
    font-size: 0.9375rem;
    color: var(--text-secondary);
  }
  .alert {
    padding: 0.85rem 1rem;
    border-radius: var(--radius-md);
    font-size: 0.875rem;
    margin-bottom: 1.5rem;
  }
  .alert-error {
    background: var(--danger-subtle);
    border: 1px solid var(--danger);
    color: var(--danger);
  }
  .auth-form {
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
  }
  .form-group {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  .form-label {
    font-size: 0.875rem;
    font-weight: 500;
    color: var(--text-primary);
  }
  .form-input {
    width: 100%;
    padding: 0.65rem 0.85rem;
    border-radius: var(--radius-md);
    border: 1px solid var(--border-color);
    background: var(--bg-secondary);
    color: var(--text-primary);
    font-size: 0.9375rem;
  }
  .form-input:focus {
    outline: none;
    border-color: var(--border-focus);
    background: var(--bg-primary);
  }
</style>
