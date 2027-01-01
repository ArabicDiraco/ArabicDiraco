<script lang="ts">
  import type { TelebeyPlan } from '$lib/data/telebey';
  import { l, lang, media, t } from '$lib/i18n';
  import { fits, STAR } from '$lib/star';
  import AppPhone from './AppPhone.svelte';

  /**
   * Our ad: somebody online next to a phone with the app, and one plan at the price we charge today. The same ad for social media
   * comes out of scripts/build-ads.mjs. Nothing here is called "ad", because ad blockers hide everything with that name.
   */
  export let plan: TelebeyPlan;

  $: days = $t('for {n} days', { n: plan.days ?? 30 });
  $: screen = $media('home.offerapp', $lang === 'ar' ? '/app/offerar.webp' : '/app/offer.webp');
</script>

<section class="offer">
  <h2>{$t('Internet in the UAE')} <br /><span>{$t('without a surprise bill')}</span></h2>
  <div class="scene">
    <img class="light back" src="/photos/offer-light.webp" alt="" width="1100" height="385" loading="lazy" />
    <img class="who" src={$media('home.offer', '/photos/offer-person.webp')} alt="" width="616" height="568" loading="lazy" />
    <img class="light" src="/photos/offer-light.webp" alt="" width="1100" height="385" loading="lazy" />
    <div class="device"><AppPhone src={screen} alt={$t('The app: {screen}', { screen: $t('My data') })} sizes="(min-width: 700px) 300px, 47vw" /></div>
    <svg class="star" viewBox="-124 -124 248 248" role="img" aria-label="{$t(plan.data)}, ${plan.price} {days}">
      <path d={STAR} fill="var(--yellow)" stroke="var(--ink)" stroke-width="7" stroke-linejoin="round" />
      <text y="-32" font-size={fits($t(plan.data), 50, 240)}>{$t(plan.data)}</text>
      <text y="38" font-size={fits(`$${plan.price}`, 78, 270)}>${plan.price}</text>
      <text y="70" font-size={fits(days, 26, 300)}>{days}</text>
    </svg>
  </div>
  <div class="bar">
    <ul>
      <li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.5v2.5M20 14v3M14 20h3M20 20v.01" /></svg>{$t('eSIM by QR code')}</li>
      <li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l4 4v14H6V4a1 1 0 0 1 1-1ZM9 14l2 2 4-4" /></svg>{$t('No contract')}</li>
      <li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-7l-4 4v-4H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z" /></svg>{$t('Help by message')}</li>
    </ul>
    <a class="btn btn--ink" href={$l(`/cart?add=${plan.id}`)} rel="nofollow">{$t('Choose {name}', { name: $t(plan.name) })}</a>
  </div>
</section>

<style>
  /* Everything is measured in the width of the ad, so it keeps its shape. */
  .offer { position: relative; container-type: inline-size; overflow: hidden; border-radius: var(--r-l); box-shadow: 0 18px 44px -18px rgb(16 32 58 / 0.28), 0 0 0 1px rgb(16 32 58 / 0.05); background: radial-gradient(120% 70% at 50% 58%, #5bbcff 0, #2a83f7 38%, #1457d8 72%, #0b3aa6 100%); color: #fff; }
  h2 { position: relative; z-index: 3; padding: 7cqw 3cqw 0; color: #fff; font-size: 9cqw; font-weight: 900; line-height: 1.05; text-align: center; }
  h2 span { display: inline-block; margin-top: 0.16em; padding: 0.12em 0.42em 0.2em; border-radius: 0.26em; background: #fff; color: #0f4fc4; font-size: 0.82em; }
  :global([dir='rtl']) h2 { line-height: 1.2; }
  :global([dir='rtl']) h2 span { margin-top: 0.34em; padding-block: 0.08em 0.2em; }
  .scene { position: relative; height: 82cqw; }
  .scene > * { position: absolute; }
  .light { left: -6cqw; bottom: -13cqw; width: 112cqw; max-width: none; height: auto; mix-blend-mode: screen; }
  .light.back { bottom: 7cqw; transform: scaleX(-1); opacity: 0.75; }
  .who { inset-inline-start: -10cqw; bottom: -0.5cqw; width: 69cqw; max-width: none; height: auto; filter: drop-shadow(0 0 1px #fff) drop-shadow(0 1.2cqw 2.6cqw rgb(5 25 80 / 0.38)); }
  :global([dir='rtl']) .who { transform: scaleX(-1); }
  .device { inset-inline-end: 3.5cqw; top: 5cqw; width: 49cqw; }
  .device :global(.phone) { width: 100%; padding: 1.3cqw; border-radius: 7.2cqw; background: #0c111a; box-shadow: 0 0 0 0.65cqw #fff, 0 0 8cqw rgb(255 255 255 / 0.5); }
  .device :global(img) { border-radius: 6cqw; }
  .star { inset-inline-start: 3cqw; top: 5cqw; width: 26cqw; transform: rotate(-8deg); filter: drop-shadow(0 1cqw 1.8cqw rgb(5 25 80 / 0.35)); }
  .star text { fill: var(--ink); font-family: var(--font-display); font-weight: 900; text-anchor: middle; }
  .bar { position: relative; z-index: 3; display: grid; gap: 1rem; padding: 1.1rem 1rem 1rem; border-radius: 22px 22px 0 0; background: #fff; color: var(--ink); }
  ul { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.5rem; margin: 0; padding: 0; list-style: none; }
  li { display: grid; justify-items: center; align-content: start; gap: 0.35rem; font-weight: 600; font-size: 0.88rem; line-height: 1.25; text-align: center; }
  li svg { width: 1.6rem; height: 1.6rem; fill: none; stroke: var(--deep); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }

  @media (min-width: 700px) {
    h2 { position: absolute; inset-inline-start: 0; top: 0; padding: 7.2cqw 0 0; padding-inline-start: 4.6cqw; font-size: 5cqw; text-align: start; }
    .scene { height: 41.5cqw; }
    .light { bottom: -9cqw; opacity: 0.8; }
    .light.back { bottom: -3cqw; }
    .who { inset-inline: auto 27.5cqw; width: 41cqw; }
    .device { inset-inline-end: 4.6cqw; top: 3.4cqw; width: 26.5cqw; }
    .device :global(.phone) { padding: 0.7cqw; border-radius: 3.9cqw; box-shadow: 0 0 0 0.35cqw #fff, 0 0 4.5cqw rgb(255 255 255 / 0.5); }
    .device :global(img) { border-radius: 3.2cqw; }
    .star { inset-inline-start: 15cqw; top: 24cqw; width: 14.5cqw; }
    .bar { display: flex; justify-content: space-between; align-items: center; gap: 1.5rem; padding: 1rem 4.6cqw; border-radius: 28px 28px 0 0; }
    ul { display: flex; flex-wrap: wrap; gap: 0.5rem clamp(1rem, 3cqw, 2.4rem); }
    li { display: flex; align-items: center; gap: 0.6rem; font-size: 1rem; }
  }
</style>
