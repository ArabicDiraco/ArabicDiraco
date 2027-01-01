<script lang="ts">
  import { l, t } from '$lib/i18n';
  export let title: string;
  export let tiles: { sticker: string; href: string; color: string; name: string; text: string; action: string }[];
</script>

<section>
  <div class="row-head"><h2>{title}</h2></div>
  <ul style:--n={tiles.length}>
    {#each tiles as m (m.href)}
      <li>
        <a href={$l(m.href)}>
          <div class="art" style:background={m.color}><img src={m.sticker} alt="" width="220" height="220" loading="lazy" /></div>
          <div class="box">
            <h3>{$t(m.name)}</h3>
            <p>{$t(m.text)}</p>
            <span>{$t(m.action)}</span>
          </div>
        </a>
      </li>
    {/each}
  </ul>
</section>

<style>
  ul { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 1.5rem 1.25rem; margin: 0; padding: 0; list-style: none; }
  a { display: flex; flex-direction: column; height: 100%; color: var(--ink); }
  .art { display: grid; place-items: center; height: 17.5rem; padding-bottom: 2.75rem; border-radius: var(--r-l); }
  .art img { width: min(12.5rem, 70%); transition: transform 200ms ease; }
  a:hover .art img { transform: rotate(-5deg); }
  .box { position: relative; flex: 1; display: flex; flex-direction: column; align-items: flex-start; margin: -3.5rem 0.85rem 0; padding: 1.35rem 1.4rem; border-radius: 20px; background: #fff; box-shadow: 0 18px 44px -18px rgb(16 32 58 / 0.28), 0 0 0 1px rgb(16 32 58 / 0.05); }
  h3 { font-size: 1.45rem; }
  p { margin: 0.55rem 0 0.9rem; color: var(--text); }
  .box span { margin-top: auto; color: var(--deep); font-weight: 700; }
  a:hover .box span { text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 4px; }
  @media (max-width: 1020px) { ul { grid-template-columns: repeat(min(var(--n), 2), minmax(0, 1fr)); } }
  @media (max-width: 760px) {
    ul { grid-template-columns: minmax(0, 1fr); gap: 2rem; }
    .art { height: 14rem; }
    .art img { width: 10rem; }
  }
</style>
