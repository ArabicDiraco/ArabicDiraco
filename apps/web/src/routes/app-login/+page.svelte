<script lang="ts">
  import { page } from '$app/stores';
  import SeoHead from '$components/common/SeoHead.svelte';

  $: user = $page.data.user;
</script>

<SeoHead title="Log in to the app" description="Log in to the Arabic Diraco app." />

<section>
  <img src={user?.avatarUrl || '/icons/user.svg'} alt="" width="104" height="104" />
  <h1>Log in to the app as {user?.displayName}?</h1>
  <p>The Arabic Diraco app will show your name, saved stories and watchlist.</p>
  <!-- A plain form: the answer goes to the app, not to this page. -->
  <form method="POST" action={$page.url.search}>
    <button type="submit" class="ad-btn">Continue</button>
  </form>
  <form method="POST" action="/api/auth/logout">
    <button type="submit" class="other">Log out and use another account</button>
  </form>
</section>

<style>
  section {
    max-width: 22rem;
    margin: 0 auto;
    padding: 4rem var(--gutter);
    text-align: center;
  }

  img {
    border-radius: 50%;
    object-fit: cover;
  }

  h1 {
    margin: 1.25rem 0 0.5rem;
    font-size: 1.5rem;
    letter-spacing: -0.025em;
    line-height: 1.2;
    overflow-wrap: anywhere;
  }

  p {
    margin: 0 0 1.75rem;
    color: var(--ad-muted);
  }

  .ad-btn {
    width: 100%;
  }

  .other {
    margin-top: 0.75rem;
    padding: 0.75rem;
    border: 0;
    background: none;
    color: var(--ad-muted);
    font: inherit;
    font-size: 0.875rem;
    cursor: pointer;
  }

  .other:hover {
    color: var(--ad-ink);
  }
</style>
