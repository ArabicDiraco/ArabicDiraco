<script lang="ts">
  /** Framed AUTHENTIC marketing screen card (1320 × 2868), matching AppShot proportions. */
  export let src: string;
  export let alt: string;
  export let label = '';
  export let eager = false;
</script>

<div class="authentic-shot">
  <img {src} {alt} width="1320" height="2868" loading={eager ? 'eager' : 'lazy'} decoding="async" />
  {#if label}<div class="float-card"><span class="dot"></span>{label}</div>{/if}
</div>

<style>
  .authentic-shot {
    position: relative;
    display: flex;
    justify-content: center;
    align-items: flex-start;
    height: 36rem;
    border-radius: var(--radius-xl);
    background: #ffffff;
    border: 1px solid var(--ad-border);
    overflow: hidden;
  }

  img {
    display: block;
    width: 100%;
    max-width: 22rem;
    height: auto;
  }

  .float-card {
    position: absolute;
    left: 50%;
    bottom: 1.75rem;
    transform: translateX(-50%);
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.6875rem 1.125rem;
    border-radius: 999px;
    background: #ffffff;
    border: 1px solid var(--ad-border);
    box-shadow: 0 8px 24px rgba(16, 18, 24, 0.08);
    font-size: 0.9375rem;
    font-weight: 500;
    color: var(--ad-ink);
    white-space: nowrap;
  }

  .dot {
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    background: #1f9d55;
    flex: none;
  }

  @media (max-width: 640px) {
    .authentic-shot {
      height: 28rem;
    }

    img {
      max-width: 17rem;
    }

    .float-card {
      bottom: 1.25rem;
      font-size: 0.8125rem;
    }
  }
</style>
