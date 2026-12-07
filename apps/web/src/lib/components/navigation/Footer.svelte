<script lang="ts">
  /** Narrow footer for sign-in and form pages (640px), wide elsewhere (1152px). */
  export let narrow = false;
  const year = new Date().getFullYear();
</script>

<footer class="ad-footer" class:narrow>
  <div>&copy; {year} Arabic Diraco</div>
</footer>

<style>
  .ad-footer {
    margin-top: auto;
    background: var(--ad-band);
    border-top: 1px solid var(--ad-line);
    font-size: 0.75rem;
    color: var(--ad-muted);
  }

  .ad-footer > div {
    max-width: 72rem;
    margin: 0 auto;
    padding: 1rem 1.25rem;
  }

  .narrow > div {
    max-width: 40rem;
  }
</style>
