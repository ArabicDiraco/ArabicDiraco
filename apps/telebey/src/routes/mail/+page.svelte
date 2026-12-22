<script lang="ts">
  import type { PageData } from './$types';

  export let data: PageData;

  let name = data.user?.displayName ?? '';
  let email = data.user?.email ?? '';
  let subject = '';
  let message = '';
  let sending = false;
  let error = '';
  let sentOk = '';
  let messages = data.messages;

  async function submitTicket() {
    error = '';
    sentOk = '';
    sending = true;
    try {
      const res = await fetch('/api/telebey/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ kind: 'support', name, email, subject, message })
      });
      const body = await res.json();
      if (!res.ok) {
        error = body?.error || 'Could not send message.';
      } else {
        sentOk = `Message ${body.item.id} received by Telebey Support.`;
        subject = '';
        message = '';
        if (data.user) {
          messages = [body.item, ...messages];
        }
      }
    } catch {
      error = 'Network error contacting Telebey Support.';
    } finally {
      sending = false;
    }
  }
</script>

<svelte:head><title>Contact &amp; Support | Telebey</title></svelte:head>

<section class="mail-wrap">
  <div class="tb-container mail-grid">
    <div>
      <span class="cs-pill">Telebey Support</span>
      <h1>Contact Telebey</h1>
      <p class="lead">Send a real support inquiry, billing question, or eSIM request straight to the Telebey Operations Desk in Diraco Admin.</p>

      <form class="ad-card mail-form" on:submit|preventDefault={submitTicket}>
        {#if error}<div class="alert err">{error}</div>{/if}
        {#if sentOk}<div class="alert ok">{sentOk}</div>{/if}

        <div class="row2">
          <label>
            <span>Your Name</span>
            <input type="text" required bind:value={name} placeholder="Full name" />
          </label>
          <label>
            <span>Email</span>
            <input type="email" required bind:value={email} placeholder="you@example.com" />
          </label>
        </div>

        <label>
          <span>Subject</span>
          <input type="text" required bind:value={subject} placeholder="e.g. eSIM activation or roaming question" />
        </label>

        <label>
          <span>Message</span>
          <textarea rows="4" required bind:value={message} placeholder="Tell us how we can help..."></textarea>
        </label>

        <button type="submit" class="btn-dark" disabled={sending}>
          {sending ? 'Sending...' : 'Send Message'}
        </button>
      </form>
    </div>

    <aside class="mail-side">
      <div class="ad-card inbox-card">
        <h2>Your Support Tickets</h2>
        {#if !data.user}
          <p class="muted">Sign in with AUTHENTIC to track the live status of your support tickets.</p>
          <a href="/login?next=/mail" class="btn-ghost">Sign in with AUTHENTIC</a>
        {:else if messages.length === 0}
          <p class="muted">No support messages sent yet.</p>
        {:else}
          <div class="ticket-list">
            {#each messages as m (m.id)}
              <article class="ticket">
                <div class="ticket-top">
                  <strong>{m.subject}</strong>
                  <span class="st {m.status}">{m.status}</span>
                </div>
                <p>{m.message}</p>
                <span class="dt">{new Date(m.createdAt).toLocaleString()}</span>
              </article>
            {/each}
          </div>
        {/if}
      </div>
    </aside>
  </div>
</section>

<style>
  .mail-wrap { padding: 3.5rem 0 5rem; }
  .mail-grid { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 0.9fr); gap: 2rem; align-items: start; }
  .cs-pill { display: inline-block; padding: 0.3rem 0.8rem; border-radius: 999px; background: #e5f7ff; color: #008bcc; font-size: 0.72rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; margin-bottom: 0.75rem; }
  h1 { font-size: clamp(2rem, 4vw, 2.75rem); margin-bottom: 0.6rem; }
  .lead { margin: 0 0 1.75rem; color: var(--ad-muted); line-height: 1.6; }
  .mail-form, .inbox-card { padding: 1.75rem; display: grid; gap: 1rem; }
  .row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
  label { display: grid; gap: 0.35rem; font-size: 0.86rem; font-weight: 600; color: var(--ad-ink); }
  input, textarea { width: 100%; padding: 0.75rem 0.95rem; border-radius: 12px; border: 1px solid var(--ad-line); background: var(--ad-fill); font: inherit; }
  .alert { padding: 0.8rem 1rem; border-radius: 12px; font-size: 0.88rem; }
  .alert.err { background: #fef2f2; color: #b91c1c; }
  .alert.ok { background: #f0fdf4; color: #166534; }
  .btn-dark, .btn-ghost { display: inline-flex; align-items: center; justify-content: center; height: 2.85rem; padding: 0 1.4rem; border: 0; border-radius: 999px; font-weight: 600; font-size: 0.9rem; cursor: pointer; width: fit-content; }
  .btn-dark { background: var(--ad-ink); color: #fff; }
  .btn-ghost { background: var(--ad-fill); color: var(--ad-ink); }
  .inbox-card h2 { font-size: 1.2rem; }
  .muted { margin: 0; color: var(--ad-muted); font-size: 0.9rem; line-height: 1.5; }
  .ticket-list { display: grid; gap: 0.85rem; }
  .ticket { padding: 0.9rem 1rem; border-radius: 12px; background: var(--ad-fill); display: grid; gap: 0.35rem; }
  .ticket-top { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; }
  .ticket p { margin: 0; font-size: 0.86rem; color: var(--ad-text); }
  .dt { font-size: 0.76rem; color: var(--ad-muted); }
  .st { padding: 0.15rem 0.55rem; border-radius: 999px; font-size: 0.72rem; font-weight: 700; text-transform: uppercase; background: #e5f7ff; color: #008bcc; }
  .st.resolved { background: #dcfce7; color: #166534; }
  @media (max-width: 860px) { .mail-grid, .row2 { grid-template-columns: 1fr; } }
</style>
