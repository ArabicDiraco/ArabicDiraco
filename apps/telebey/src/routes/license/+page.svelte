<script lang="ts">
  import { OPEN_SOURCE_LICENSES } from '$lib/data/telebey';
</script>

<svelte:head><title>Open Source Licenses | Telebey</title></svelte:head>

<section class="lg-hero">
  <div class="tb-container lg-in">
    <span class="kicker">Legal</span>
    <h1>Open Source Licenses</h1>
    <p>The Telebey platform gratefully acknowledges the open-source software packages below.</p>
  </div>
</section>

<div class="tb-container lg-in lg-body">
  <div class="ad-card table-wrap">
    <table>
      <thead>
        <tr>
          <th>Package</th>
          <th>Version</th>
          <th>License</th>
          <th>Description</th>
        </tr>
      </thead>
      <tbody>
        {#each OPEN_SOURCE_LICENSES as lib}
          <tr>
            <td><a href={lib.url} target="_blank" rel="noopener noreferrer">{lib.name}</a></td>
            <td><code>{lib.version}</code></td>
            <td><span class="badge">{lib.license}</span></td>
            <td>{lib.description}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</div>

<style>
  .lg-hero { background: var(--ad-ink); color: #fff; padding: 3.5rem 0; }
  .lg-in { max-width: 920px; }
  .kicker { display: block; font-size: 0.75rem; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: rgba(255, 255, 255, 0.7); margin-bottom: 0.6rem; }
  .lg-hero h1 { color: #fff; font-size: clamp(2rem, 4vw, 2.6rem); margin-bottom: 0.6rem; }
  .lg-hero p { margin: 0; color: rgba(255,255,255,0.8); }
  .lg-body { padding-block: 3rem 5rem; }
  .table-wrap { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
  th, td { padding: 0.9rem 1rem; text-align: left; border-bottom: 1px solid var(--ad-line); }
  thead th { background: var(--ad-fill); font-weight: 600; color: var(--ad-ink); }
  td a { color: #1877f2; font-weight: 600; }
  .badge { padding: 0.18rem 0.55rem; border-radius: 6px; background: var(--ad-fill); color: #1877f2; font-size: 0.76rem; font-weight: 700; }
</style>
