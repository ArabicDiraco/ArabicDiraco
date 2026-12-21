<script lang="ts">
  /** Where the payer is: 1 Details, 2 Review, 3 Receipt. */
  export let current: 1 | 2 | 3;
  const steps = ['Details', 'Review', 'Receipt'];
</script>

<ol class="steps" aria-label="Payment steps">
  {#each steps as label, i}
    <li class:done={i + 1 < current} class:active={i + 1 === current} aria-current={i + 1 === current ? 'step' : undefined}>
      <span class="num">{i + 1}</span>
      {label}
    </li>
  {/each}
</ol>

<style>
  .steps {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin: 1.25rem 0 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.25rem 0.875rem 0.25rem 0.25rem;
    border-radius: 999px;
    background: #ffffff;
    font-family: var(--ad-heading-font);
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--ad-muted);
  }

  .num {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.5rem;
    height: 1.5rem;
    border-radius: 999px;
    background: var(--ad-fill);
    font-size: 0.75rem;
  }

  li.active {
    background: var(--ad-ink);
    color: #ffffff;
  }

  li.active .num {
    background: rgba(255, 255, 255, 0.16);
  }

  li.done {
    color: var(--ad-ink);
  }
</style>
