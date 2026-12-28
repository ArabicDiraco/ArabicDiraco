<script lang="ts">
  /** Links to someone's own pages, as grey tiles: "Watchlist", "Homes". */
  export let items: { href: string; title: string; text: string }[];
</script>

<ul>
  {#each items as item (item.href)}
    <li>
      <a href={item.href}><strong>{item.title}</strong><span>{item.text}</span></a>
    </li>
  {/each}
</ul>

<style>
  ul {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1rem;
    margin: 1rem 0 0;
    padding: 0;
    list-style: none;
  }

  a {
    display: grid;
    align-content: start;
    gap: 0.2rem;
    height: 100%;
    padding: 1.1rem 1.25rem;
    border-radius: 16px;
    background: var(--ad-fill);
    color: var(--ad-navy);
    text-decoration: none;
  }

  a:hover {
    background: var(--ad-fill-hover);
  }

  span {
    font-size: 0.875rem;
    color: var(--ad-muted);
  }

  @media (max-width: 720px) {
    ul {
      grid-template-columns: minmax(0, 1fr);
      gap: 0.75rem;
    }
  }
</style>
