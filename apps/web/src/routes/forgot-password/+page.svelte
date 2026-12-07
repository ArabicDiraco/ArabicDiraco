<script lang="ts">
  import { enhance } from '$app/forms';
  import SeoHead from '$components/common/SeoHead.svelte';
  import Button from '$components/common/Button.svelte';

  export let form;
  let isSubmitting = false;
</script>

<SeoHead
  title="Forgot Password - Arabic Diraco"
  description="Reset your Arabic Diraco account password."
  noIndex={true}
/>

<div class="auth-container">
  <div class="auth-card">
    <div class="auth-header">
      <h1 class="auth-title">Reset your password</h1>
      <p class="auth-subtitle">Enter your email and we'll send a recovery link</p>
    </div>

    {#if form?.success}
      <div class="alert alert-success" role="status">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
          <polyline points="22 4 12 14.01 9 11.01"/>
        </svg>
        <span>{form.message}</span>
      </div>
      <div class="auth-footer">
        <a href="/login" class="form-link-bold">Return to Sign In</a>
      </div>
    {:else}
      {#if form?.error}
        <div class="alert alert-error" role="alert">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10"/>
            <line x1="12" y1="8" x2="12" y2="12"/>
            <line x1="12" y1="16" x2="12.01" y2="16"/>
          </svg>
          <span>{form.error}</span>
        </div>
      {/if}

      <form
        method="POST"
        class="auth-form"
        use:enhance={() => {
          isSubmitting = true;
          return async ({ update }) => {
            isSubmitting = false;
            await update();
          };
        }}
      >
        <div class="form-group">
          <label for="email" class="form-label">Email Address</label>
          <input
            type="email"
            id="email"
            name="email"
            value={form?.email ?? ''}
            class="form-input"
            placeholder="name@example.com"
            required
            autocomplete="email"
          />
        </div>

        <Button
          type="submit"
          variant="primary"
          fullWidth={true}
          loading={isSubmitting}
        >
          Send Reset Link
        </Button>
      </form>

      <div class="auth-footer">
        <p>Remember your password? <a href="/login" class="form-link-bold">Sign in</a></p>
      </div>
    {/if}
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
    letter-spacing: -0.02em;
    margin-bottom: 0.5rem;
  }

  .auth-subtitle {
    font-size: 0.9375rem;
    color: var(--text-secondary);
  }

  .alert {
    display: flex;
    align-items: center;
    gap: 0.75rem;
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

  .alert-success {
    background: var(--success-subtle);
    border: 1px solid var(--success);
    color: var(--success);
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

  .form-link-bold {
    color: var(--accent);
    font-weight: 600;
  }

  .form-link-bold:hover {
    text-decoration: underline;
  }

  .form-input {
    width: 100%;
    padding: 0.65rem 0.85rem;
    border-radius: var(--radius-md);
    border: 1px solid var(--border-color);
    background: var(--bg-secondary);
    color: var(--text-primary);
    font-size: 0.9375rem;
    transition: all 0.15s ease;
  }

  .form-input:focus {
    outline: none;
    border-color: var(--border-focus);
    background: var(--bg-primary);
    box-shadow: 0 0 0 3px rgba(23, 58, 99, 0.15);
  }

  .auth-footer {
    margin-top: 2rem;
    padding-top: 1.5rem;
    border-top: 1px solid var(--border-subtle);
    text-align: center;
    font-size: 0.875rem;
    color: var(--text-secondary);
  }
</style>
