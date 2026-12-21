<script lang="ts">
  /** Full-width showcase panel for multi-screen AUTHENTIC preview sheets (3680 × 2000). */
  export let src: string;
  export let alt: string;
  export let kicker = '';
  export let title: string;
  export let text: string;
  export let caption = '';
  export let id = '';
</script>

<section class="preview-section" id={id || undefined}>
  <div class="head">
    <div>
      {#if kicker}<p class="kicker">{kicker}</p>{/if}
      <h2>{title}</h2>
    </div>
    <p class="desc">{text}</p>
  </div>
  <figure class="sheet">
    <img {src} {alt} width="3680" height="2000" loading="lazy" decoding="async" />
    {#if caption}<figcaption>{caption}</figcaption>{/if}
  </figure>
</section>

<style>
  .preview-section {
    padding: 3.5rem var(--gutter);
    border-bottom: 1px dashed var(--ad-line);
  }

  .head {
    display: grid;
    grid-template-columns: 1.1fr 1fr;
    gap: 2.5rem;
    align-items: end;
    margin-bottom: 2rem;
  }

  h2 {
    margin: 0;
    font-size: clamp(1.75rem, 3vw, 2.25rem);
    line-height: 1.1;
    letter-spacing: -0.025em;
  }

  .desc {
    margin: 0;
    font-size: 1.0625rem;
    color: var(--ad-muted);
  }

  .sheet {
    margin: 0;
    border-radius: var(--radius-xl);
    border: 1px solid var(--ad-card-line);
    background: var(--ad-fill);
    overflow: hidden;
  }

  img {
    display: block;
    width: 100%;
    height: auto;
  }

  figcaption {
    padding: 0.75rem 1.25rem;
    border-top: 1px solid var(--ad-line);
    background: #ffffff;
    font-size: 0.8125rem;
    color: var(--ad-muted);
  }

  @media (max-width: 900px) {
    .head {
      grid-template-columns: 1fr;
      gap: 1rem;
    }
  }

  @media (max-width: 640px) {
    .preview-section {
      padding: 2.5rem var(--gutter);
    }

    .sheet {
      margin-inline: calc(-1 * var(--gutter));
      border-radius: 0;
      border-inline: 0;
    }

    figcaption {
      padding-inline: var(--gutter);
    }
  }
</style>
