<script lang="ts">
  import { page } from '$app/stores';
  import { HELP, helpAnchor } from '$lib/help';

  /** A search result links to /help#q2: that question opens. */
  $: target = $page.url.hash.slice(1);
</script>

<svelte:head>
  <title>Help — Diraco Pay</title>
</svelte:head>

<section class="band">
  <div class="container narrow">
    <h1>Help</h1>
    <p>Answers to common questions about paying a DIRACO invoice.</p>
  </div>
</section>

<section class="section">
  <div class="container narrow">
    <div class="faq">
      {#each HELP as item, i}
        <details class="card" id={helpAnchor(i)} open={target === helpAnchor(i)}>
          <summary>{item.q}</summary>
          <p>{item.a}</p>
        </details>
      {/each}
    </div>

    <div class="card card--wide contact">
      <h3>Still need help?</h3>
      <p>Contact the DIRACO team through the contact page on diraco.com and mention your invoice or receipt number.</p>
      <div class="actions">
        <a href="https://diraco.com/contact" class="btn btn--secondary">Contact DIRACO</a>
      </div>
    </div>
  </div>
</section>

<style>
  .faq {
    display: grid;
    gap: 0.75rem;
    margin-bottom: 2rem;
  }

  details.card {
    padding: 0;
    scroll-margin-top: 6rem;
  }

  details.card:target {
    border-color: var(--ad-border-strong);
  }

  summary {
    padding: 1.125rem 1.25rem;
    font-family: var(--ad-heading-font);
    font-weight: 600;
    color: var(--ad-ink);
    cursor: pointer;
    list-style: none;
    display: flex;
    justify-content: space-between;
    gap: 1rem;
  }

  summary::-webkit-details-marker {
    display: none;
  }

  summary::after {
    content: '+';
    color: var(--ad-muted);
  }

  details[open] summary::after {
    content: '−';
  }

  details p {
    margin: 0;
    padding: 0 1.25rem 1.25rem;
    color: var(--ad-text);
    font-size: 0.9375rem;
  }

  .contact .actions {
    margin-top: 1.25rem;
  }
</style>
