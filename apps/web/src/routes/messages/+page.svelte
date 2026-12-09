<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
</script>

<SeoHead title="Messages — Arabic Diraco" description="Your messages on Arabic Diraco." noIndex={true} />

<div class="au-page">
  <header class="pg-head">
    <h1 class="pg-title">Messages</h1>
  </header>

  <section class="soon">
    <span class="soon-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6.5a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-6.6l-4.8 3.6a.6.6 0 0 1-1-.5v-3.1A3 3 0 0 1 3 14.5z" /><circle cx="8.5" cy="10.5" r="0.5" fill="currentColor" /><circle cx="12" cy="10.5" r="0.5" fill="currentColor" /><circle cx="15.5" cy="10.5" r="0.5" fill="currentColor" /></svg>
    </span>
    <h2 class="soon-title">No messages yet</h2>
    <p class="soon-text">Chat is coming soon. You'll be able to talk with creators and other members right here.</p>
    <div class="soon-actions">
      <a class="btn" href="/creators">Discover creators</a>
      <a class="btn ghost" href="/profile">Back to dashboard</a>
    </div>
  </section>
</div>

<style>
  .pg-head {
    margin-bottom: 1.75rem;
  }

  .pg-title {
    margin: 0;
    font-family: var(--ad-heading-font);
    font-size: clamp(1.875rem, 4vw, 2.5rem);
    font-weight: 800;
    color: var(--ad-navy);
  }

  .soon {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 3.5rem 1.5rem;
    border: 1px solid var(--ad-line);
    border-radius: 1rem;
    background: linear-gradient(180deg, #f7f9fb, #ffffff);
    text-align: center;
  }

  .soon-icon {
    display: grid;
    place-items: center;
    width: 4.5rem;
    height: 4.5rem;
    border-radius: 50%;
    background: var(--ad-band);
    color: var(--ad-navy);
  }

  .soon-icon svg {
    width: 2.25rem;
    height: 2.25rem;
  }

  .soon-title {
    margin: 1.25rem 0 0;
    font-family: var(--ad-heading-font);
    font-size: 1.5rem;
    font-weight: 700;
    color: var(--ad-navy);
  }

  .soon-text {
    max-width: 28rem;
    margin: 0.5rem 0 0;
    color: var(--ad-muted);
    line-height: 1.6;
  }

  .soon-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.625rem;
    margin-top: 1.5rem;
  }

  .btn {
    display: inline-flex;
    align-items: center;
    height: 2.75rem;
    padding: 0 1.25rem;
    border-radius: 0.5rem;
    background: var(--ad-navy);
    font-weight: 700;
    color: #ffffff;
    text-decoration: none;
  }

  .btn:hover {
    background: var(--ad-palm);
  }

  .btn.ghost {
    background: var(--ad-band);
    color: var(--ad-navy);
  }

  .btn.ghost:hover {
    background: #e3e7ec;
  }
</style>
