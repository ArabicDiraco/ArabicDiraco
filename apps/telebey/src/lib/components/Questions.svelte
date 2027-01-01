<script lang="ts">
  import { l, t } from '$lib/i18n';
  export let title: string;
  export let questions: { q: string; a: string }[];
</script>

<section>
  <div class="row-head"><h2>{title}</h2><a href={$l('/help')}>{$t('Help center')}</a></div>
  {#each questions as f (f.q)}
    <details><summary>{$t(f.q)}</summary><p>{$t(f.a)}</p></details>
  {/each}
</section>

<style>
  section { min-width: 0; }
  details { border-bottom: 1.5px solid var(--line); }
  summary { margin-inline-start: 1.3rem; padding: 1.15rem 0; list-style-position: outside; font-family: var(--font-display); font-weight: 700; font-size: 1.25rem; color: var(--ink); cursor: pointer; }
  p { margin-inline-start: 1.3rem; padding: 0 0 1.25rem; max-width: 38rem; }
</style>
