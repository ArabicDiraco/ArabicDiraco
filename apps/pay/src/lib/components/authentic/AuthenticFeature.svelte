<script lang="ts">
  /** Alternating feature section displaying an AUTHENTIC phone poster beside explanatory copy. */
  export let src: string;
  export let alt: string;
  export let kicker = '';
  export let title: string;
  export let text: string;
  export let points: string[] = [];
  export let href = '';
  export let linkLabel = '';
  export let reverse = false;
  export let id = '';
</script>

<section class="feature" class:reverse id={id || undefined}>
  <div class="art">
    <div class="poster">
      <img {src} {alt} width="1320" height="2868" loading="lazy" decoding="async" />
    </div>
  </div>
  <div class="text">
    {#if kicker}<p class="kicker">{kicker}</p>{/if}
    <h2>{title}</h2>
    <p class="body">{text}</p>
    {#if points.length}
      <ul class="checks">
        {#each points as point}<li>{point}</li>{/each}
      </ul>
    {/if}
    {#if href}<a {href} class="btn btn--secondary more">{linkLabel} <span aria-hidden="true">›</span></a>{/if}
  </div>
</section>

<style>
  .feature {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 4rem;
    align-items: center;
    padding: 4.5rem var(--gutter);
    border-bottom: 1px dashed var(--ad-line);
  }

  .reverse .art {
    order: 2;
  }

  .art {
    display: flex;
    justify-content: center;
    align-items: flex-start;
    height: 29rem;
    padding: 1.5rem 1.5rem 0;
    border-radius: var(--radius-xl);
    background: var(--ad-fill);
    border: 1px solid var(--ad-card-line);
    overflow: hidden;
  }

  .poster {
    width: 17.5rem;
    border-radius: var(--radius-lg) var(--radius-lg) 0 0;
    overflow: hidden;
    border: 1px solid var(--ad-border);
    border-bottom: 0;
    background: #ffffff;
  }

  img {
    display: block;
    width: 100%;
    height: auto;
  }

  h2 {
    margin: 0;
    font-size: clamp(1.875rem, 3.4vw, 2.5rem);
    line-height: 1.08;
    letter-spacing: -0.03em;
  }

  .body {
    margin: 1rem 0 0;
    max-width: 30rem;
    font-size: 1.0625rem;
    color: var(--ad-muted);
  }

  .checks {
    margin-top: 1.5rem;
  }

  .more {
    margin-top: 2rem;
  }

  @media (max-width: 900px) {
    .feature {
      grid-template-columns: 1fr;
      gap: 2rem;
      padding: 3rem var(--gutter);
    }

    .reverse .art {
      order: 0;
    }

    .art {
      height: 24rem;
    }

    .poster {
      width: 15rem;
    }
  }

  @media (max-width: 640px) {
    .art {
      margin-inline: calc(-1 * var(--gutter));
      border-radius: 0;
      border-inline: 0;
    }
  }
</style>
