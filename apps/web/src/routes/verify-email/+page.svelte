<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import Button from '$components/common/Button.svelte';

  export let data;
</script>

<SeoHead title="Verify Email - Arabic Diraco" description="Verify your Arabic Diraco account email." noIndex={true} />

<div class="auth-container">
  <div class="auth-card">
    <div class="auth-header">
      {#if data.status === 'success'}
        <div class="icon-circle icon-success">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
            <polyline points="22 4 12 14.01 9 11.01"/>
          </svg>
        </div>
        <h1 class="auth-title">Email Verified</h1>
        <p class="auth-subtitle">{data.message}</p>
        <div class="action-btn">
          <a href="/login"><Button variant="primary" fullWidth={true}>Sign In</Button></a>
        </div>
      {:else}
        <div class="icon-circle icon-error">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10"/>
            <line x1="15" y1="9" x2="9" y2="15"/>
            <line x1="9" y1="9" x2="15" y2="15"/>
          </svg>
        </div>
        <h1 class="auth-title">Verification Failed</h1>
        <p class="auth-subtitle">{data.message}</p>
        <div class="action-btn">
          <a href="/"><Button variant="secondary" fullWidth={true}>Back to Home</Button></a>
        </div>
      {/if}
    </div>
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
    max-width: 440px;
    background: var(--bg-card);
    border: 1px solid var(--border-color);
    border-radius: var(--radius-xl);
    padding: 3rem 2rem;
    box-shadow: var(--shadow-lg);
    text-align: center;
  }
  .icon-circle {
    width: 64px;
    height: 64px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    margin: 0 auto 1.5rem;
  }
  .icon-success {
    background: var(--success-subtle);
    color: var(--success);
  }
  .icon-error {
    background: var(--danger-subtle);
    color: var(--danger);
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
    margin-bottom: 2rem;
  }
  .action-btn {
    width: 100%;
  }
</style>
