<script lang="ts">
  import { page } from '$app/stores';

  /** The signed-in DIRACO account. Name, email and password are managed at auth.diraco.com. */
  $: user = $page.data.user;
  $: accountUrl = $page.data.accountUrl as string | null;
  $: initial = (user?.displayName ?? '?').charAt(0).toUpperCase();
  $: count = ($page.data.receipts ?? []).length;
</script>

<svelte:head>
  <title>Profile — Diraco Pay</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<header class="head rise">
  <p class="kicker">Dashboard</p>
  <h1>Profile</h1>
</header>

<div class="layout">
  <section class="hero-card rise" style="--d: 60ms" aria-label="Your account">
    {#if user?.avatarUrl}
      <img src={user.avatarUrl} alt="" class="big-avatar" />
    {:else}
      <span class="big-avatar initials" aria-hidden="true">{initial}</span>
    {/if}
    <h2>{user?.displayName}</h2>
    <p>{user?.email}</p>
    <span class="badge">DIRACO account</span>
    <span class="ring r1" aria-hidden="true"></span><span class="ring r2" aria-hidden="true"></span>
  </section>

  <div class="stack">
    <section class="card rise" style="--d: 120ms" aria-labelledby="acc-title">
      <h2 id="acc-title">Account</h2>
      <dl>
        <div><dt>Name</dt><dd>{user?.displayName}</dd></div>
        <div><dt>Email</dt><dd>{user?.email}</dd></div>
        <div><dt>Signed in with</dt><dd>auth.diraco.com</dd></div>
        <div><dt>Payments</dt><dd>{count}</dd></div>
      </dl>
      <p class="note">Your name, email and password are managed in your DIRACO account. When you pay, your name and email for the receipt are filled in for you.</p>
      <div class="actions">
        {#if accountUrl}<a href={accountUrl} class="btn">Account settings</a>{/if}
        <form method="POST" action="/auth/logout"><button type="submit" class="btn btn--secondary">Sign out</button></form>
      </div>
    </section>

    <section class="card rise" style="--d: 180ms" aria-labelledby="safe-title">
      <h2 id="safe-title">Stay safe</h2>
      <ul class="checks">
        <li>DIRACO never asks for your password or card details by email, phone or chat.</li>
        <li>Check the invoice number and amount before you confirm.</li>
        <li>Unsure about a payment request? Check it in the Diraco Pay app first.</li>
      </ul>
    </section>
  </div>
</div>

<style>
  .head {
    margin-bottom: 1.75rem;
  }

  h1 {
    margin: 0;
    font-size: clamp(2rem, 3.4vw, 2.75rem);
    letter-spacing: -0.035em;
    line-height: 1.05;
  }

  .layout {
    display: grid;
    grid-template-columns: minmax(0, 20rem) minmax(0, 1fr);
    gap: 1.5rem;
    align-items: start;
  }

  .hero-card {
    position: relative;
    overflow: hidden;
    display: grid;
    justify-items: center;
    padding: 2.5rem 1.5rem 2rem;
    border-radius: var(--radius-xl);
    background: var(--ad-ink);
    color: #ffffff;
    text-align: center;
  }

  .big-avatar {
    position: relative;
    width: 5.5rem;
    height: 5.5rem;
    margin-bottom: 1rem;
    border-radius: 50%;
    object-fit: cover;
  }

  .initials {
    display: grid;
    place-items: center;
    background: #ffffff;
    color: var(--ad-ink);
    font-family: var(--ad-heading-font);
    font-weight: 800;
    font-size: 2rem;
  }

  .hero-card h2 {
    position: relative;
    margin: 0;
    font-size: 1.375rem;
  }

  .hero-card p {
    position: relative;
    margin: 0.25rem 0 1rem;
    font-size: 0.875rem;
    color: rgba(255, 255, 255, 0.65);
    overflow-wrap: anywhere;
  }

  .badge {
    position: relative;
    padding: 0.25rem 0.75rem;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.12);
    font-size: 0.75rem;
    font-weight: 600;
  }

  .ring {
    position: absolute;
    border: 1px dashed rgba(255, 255, 255, 0.14);
    border-radius: 50%;
    aspect-ratio: 1;
  }

  .r1 { width: 24rem; left: 50%; top: -14rem; transform: translateX(-50%); }
  .r2 { width: 15rem; left: 50%; top: -8rem; transform: translateX(-50%); }

  .stack {
    display: grid;
    gap: 1.5rem;
  }

  .card h2 {
    margin: 0 0 0.75rem;
    font-size: 1.0625rem;
  }

  dl {
    margin: 0;
    font-size: 0.9375rem;
  }

  dl div {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.75rem 0;
    border-top: 1px dashed var(--ad-line);
  }

  dt {
    color: var(--ad-muted);
  }

  dd {
    margin: 0;
    font-weight: 500;
    color: var(--ad-ink);
    text-align: right;
    overflow-wrap: anywhere;
  }

  .note {
    margin: 1rem 0 0;
    font-size: 0.875rem;
    color: var(--ad-muted);
  }

  .actions {
    margin-top: 1.25rem;
  }

  .checks {
    display: grid;
    gap: 0.75rem;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 0.9375rem;
  }

  .checks li {
    display: flex;
    gap: 0.625rem;
    color: var(--ad-ink);
  }

  .checks li::before {
    content: '';
    flex: none;
    width: 1.25rem;
    height: 1.25rem;
    margin-top: 0.125rem;
    border-radius: 50%;
    background: var(--ad-ink) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M20 6 9 17l-5-5'/%3E%3C/svg%3E") center / 0.75rem no-repeat;
  }

  .rise {
    animation: rise 0.6s cubic-bezier(0.2, 0.7, 0.2, 1) both;
    animation-delay: var(--d, 0ms);
  }

  @keyframes rise {
    from { opacity: 0; transform: translateY(12px); }
    to { opacity: 1; transform: none; }
  }

  @media (prefers-reduced-motion: reduce) {
    .rise { animation: none; }
  }

  @media (max-width: 900px) {
    .layout {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
