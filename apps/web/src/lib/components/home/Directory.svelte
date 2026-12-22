<script lang="ts">
  import Sticker from '$components/common/Sticker.svelte';
  import { sectionGroups } from '$lib/sections';
</script>

<header class="dir-hero">
  <div class="dir-hero-text">
    <h1 class="au-hero-big">Diraco</h1>
    <p class="dir-ar" lang="ar" dir="rtl">درعكو العربية</p>
    <p class="dir-lead">News, radio, markets, banking and homes, under one name and one login.</p>
  </div>
  <Sticker name="hello" size="clamp(9rem, 24vw, 15rem)" />
</header>

<nav class="dir" aria-label="All sections">
  {#each sectionGroups as group, g}
    <section class="dir-group" aria-labelledby="dir-{g}">
      <div class="dir-head">
        <h2 id="dir-{g}">{group.title}</h2>
        <p lang="ar" dir="rtl">{group.ar}</p>
      </div>
      <ul>
        {#each group.items as item}
          <li>
            <a href={item.href}>
              <Sticker name={item.sticker} size="4.5rem" />
              <span class="dir-main">
                <span class="dir-name">{item.name}</span>
                <span class="dir-text">{item.text}</span>
              </span>
              <span class="dir-item-ar" lang="ar" dir="rtl">{item.ar}</span>
            </a>
          </li>
        {/each}
      </ul>
    </section>
  {/each}
</nav>

<style>
  .dir-hero {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1.5rem;
    max-width: var(--container-max);
    margin: 0 auto;
    padding: 2rem var(--gutter);
    background: var(--ad-band);
  }

  .dir-ar {
    width: fit-content;
    margin: 0.75rem 0 0;
    font-size: 1.375rem;
    line-height: 1.4;
    color: var(--ad-ink);
  }

  .dir-lead {
    margin: 0.75rem 0 0;
    max-width: 26rem;
    font-size: 1.0625rem;
    line-height: 1.5;
    color: var(--ad-muted);
  }

  .dir {
    max-width: var(--container-max);
    margin: 0 auto;
    padding: 1rem var(--gutter) 0;
  }

  .dir-group {
    display: grid;
    grid-template-columns: 13rem minmax(0, 1fr);
    gap: 2rem;
    padding: 1.75rem 0;
    border-bottom: 1px solid var(--ad-line);
  }

  .dir-head h2 {
    font-size: 1.25rem;
  }

  .dir-head p {
    width: fit-content;
    margin: 0.125rem 0 0;
    font-size: 1rem;
    color: var(--ad-muted);
  }

  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  li + li {
    border-top: 1px dashed var(--ad-line);
  }

  li a {
    display: flex;
    align-items: center;
    gap: 1rem;
    margin-inline: -0.75rem;
    padding: 0.5rem 0.75rem;
    border-radius: var(--radius-lg);
    color: inherit;
    text-decoration: none;
  }

  li a:hover {
    background: var(--ad-band);
  }

  .dir-main {
    flex: 1;
    min-width: 0;
  }

  .dir-name {
    display: block;
    font-family: var(--ad-heading-font);
    font-size: 1.125rem;
    font-weight: 600;
    color: var(--ad-ink);
  }

  .dir-text {
    display: block;
    font-size: 0.9375rem;
    line-height: 1.45;
    color: var(--ad-muted);
  }

  .dir-item-ar {
    font-size: 1.0625rem;
    color: var(--ad-ink);
  }

  @media (max-width: 760px) {
    .dir-group {
      grid-template-columns: minmax(0, 1fr);
      gap: 0.75rem;
      padding: 1.5rem 0;
    }

    .dir-head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 1rem;
    }
  }

  @media (max-width: 640px) {
    .dir-hero {
      gap: 0.5rem;
      padding-block: 1.5rem;
    }

    .dir-lead {
      font-size: 0.9375rem;
    }
  }
</style>
