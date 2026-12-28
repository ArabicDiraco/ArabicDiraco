<script lang="ts">
  import Sticker from '$components/common/Sticker.svelte';
  import { homeSections } from '$lib/sections';
</script>

<nav class="shelf-wrap" aria-labelledby="shelf-title">
  <div class="au-section-head">
    <h2 class="au-section-title" id="shelf-title">Around Diraco</h2>
    <a class="au-see-all" href="/overview">All sections</a>
  </div>
  <ul class="shelf">
    {#each homeSections as s}
      <li>
        <a href={s.href}>
          <Sticker name={s.sticker} size="100%" lazy />
          <span>{s.name}</span>
        </a>
      </li>
    {/each}
  </ul>
</nav>

<style>
  .shelf-wrap {
    margin-top: 3rem;
  }

  .shelf {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(8, minmax(0, 1fr));
    gap: 1rem;
  }

  .shelf a {
    display: block;
    color: var(--ad-ink);
    text-decoration: none;
    text-align: center;
  }

  .shelf a :global(.sticker) {
    transition: transform 0.18s ease;
  }

  .shelf a:hover :global(.sticker) {
    transform: rotate(-4deg);
  }

  .shelf span {
    display: block;
    margin-top: 0.25rem;
    font-family: var(--ad-heading-font);
    font-size: 0.875rem;
    font-weight: 600;
    line-height: 1.25;
  }

  @media (max-width: 760px) {
    .shelf {
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 1.25rem 0.75rem;
    }

    .shelf span {
      font-size: 0.8125rem;
    }
  }
</style>
