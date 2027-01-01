<script lang="ts">
  import { t } from '$lib/i18n';
  import { OPEN_SOURCE_LICENSES } from '$lib/data/telebey';
</script>

<svelte:head><title>{$t('Open Source Licenses | Telebey')}</title></svelte:head>

<section class="page-head">
  <div class="tb-container">
    <h1>{$t('Open source')}</h1>
    <p>{$t('Telebey is built with these open-source projects.')}</p>
  </div>
</section>

<div class="tb-container section">
  <div class="wrap">
    <table>
      <thead>
        <tr>
          <th>{$t('Package')}</th>
          <th>{$t('Version')}</th>
          <th>{$t('License')}</th>
          <th>{$t('Description')}</th>
        </tr>
      </thead>
      <tbody>
        {#each OPEN_SOURCE_LICENSES as lib}
          <tr>
            <td><a href={lib.url} target="_blank" rel="noopener noreferrer">{$t(lib.name)}</a></td>
            <td><code>{lib.version}</code></td>
            <td><span class="lic">{lib.license}</span></td>
            <td>{$t(lib.description)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</div>

<style>
  .wrap { overflow-x: auto; }
  table { width: 100%; min-width: 40rem; border-collapse: collapse; }
  th, td { padding: 0.9rem 1rem 0.9rem 0; text-align: start; vertical-align: top; border-bottom: 1.5px solid var(--line); }
  th { color: var(--ink); }
  td a { color: var(--deep); font-weight: 700; text-decoration: underline; text-underline-offset: 3px; }
  .lic { font-weight: 700; color: var(--ink); }
</style>
