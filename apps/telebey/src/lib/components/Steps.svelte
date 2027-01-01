<script lang="ts">
  import { t } from '$lib/i18n';
  export let title: string;
  export let steps: { name: string; text: string }[];
</script>

<section>
  <div class="row-head"><h2>{title}</h2></div>
  <ol>
    {#each steps as s, i (s.name)}
      <li><span aria-hidden="true">{i + 1}</span><div><h3>{$t(s.name)}</h3><p>{$t(s.text)}</p></div></li>
    {/each}
  </ol>
  <slot />
</section>

<style>
  section { min-width: 0; }
  ol { display: grid; gap: 1.1rem; margin: 0; padding: 0; list-style: none; }
  li { display: grid; grid-template-columns: 4.75rem 1fr; gap: 1.1rem; align-items: center; }
  li > span { display: grid; place-items: center; height: 4.75rem; border-radius: var(--r-m); background: #fff1c4; color: var(--ink); font-family: var(--font-display); font-weight: 900; font-size: 2.4rem; line-height: 1; }
  li:nth-child(2) > span { background: #ffe0d8; }
  li:nth-child(3) > span { background: #d2f4ea; }
  li:nth-child(4) > span { background: #d9edfe; }
  p { margin-top: 0.2rem; }
</style>
