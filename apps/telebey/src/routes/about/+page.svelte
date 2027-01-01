<script lang="ts">
  import Seller from '$lib/components/Seller.svelte';
  import { l, lang, media, t, tx } from '$lib/i18n';
  import { regionList } from '$lib/region';
  import type { PageData } from './$types';

  export let data: PageData;

  const promises = [
    { title: tx('You see the price first'), text: tx('What’s on the card is what you pay, for the days on the card. It never renews by itself.') },
    { title: tx('You see your data'), text: tx('Every line shows what you’ve used and when that was measured.') },
    { title: tx('You can stop a lost SIM'), text: tx('Block it yourself on this site or in the app, day or night.') },
    { title: tx('You choose the language'), text: tx('This site, the app and our emails are in Arabic and English.') }
  ];
  $: countries = regionList(data.market.sells, $lang);
</script>

<svelte:head>
  <title>{$t('About Telebey')}</title>
  <meta name="description" content={$t('What Telebey sells, how it works and who is behind it.')} />
</svelte:head>

<section class="page-head page-head--blue">
  <div class="tb-container head-split">
    <div>
      <h1>{$t('About Telebey')}</h1>
      <p>{$t('Telebey sells mobile data for at home and while you travel, home internet without a cable, and the phones and routers to go with it.')}</p>
      <div class="btn-row"><a class="btn btn--ink" href={$l('/plans')}>{$t('See plans')}</a></div>
    </div>
    <img src={$media('about.head', '/stickers/hello.svg')} alt="" width="270" height="270" />
  </div>
</section>

<section class="section">
  <div class="tb-container">
    <h2>{$t('How we do things')}</h2>
    <dl>{#each promises as p (p.title)}<div><dt>{$t(p.title)}</dt><dd>{$t(p.text)}</dd></div>{/each}</dl>
  </div>
</section>

<section class="section bey">
  <div class="tb-container row">
    <img src="/stickers/karak.svg" alt="" width="230" height="230" loading="lazy" />
    <div>
      <h2>{$t('This is Bey')}</h2>
      <p>{$t('A SIM card with arms, legs and a karak habit. Bey shows you around the site and the app, and lives in your chats as a sticker.')}</p>
      <a class="btn btn--ink" href={$l('/stickers')}>{$t('Get the sticker pack')}</a>
    </div>
  </div>
</section>

<section class="section">
  <div class="tb-container who">
    <div>
      <h2>{$t('Who is behind it')}</h2>
      <p>{$t('Telebey is made by')} {#if data.diracoUrl}<a class="link" href={data.diracoUrl} target="_blank" rel="noopener noreferrer">{$t('Arabic Diraco')}</a>{:else}{$t('Arabic Diraco')}{/if}. {$t('You can order from {countries}.', { countries })}</p>
    </div>
    <div><h2>{$t('Reach us')}</h2><Seller /></div>
  </div>
</section>

<style>
  dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); gap: 2rem; margin: 1.75rem 0 0; }
  dt { font-family: var(--font-display); font-weight: 800; font-size: 1.35rem; line-height: 1.2; color: var(--ink); }
  dd { margin: 0.4rem 0 0; }
  .bey { background: #ff8a6e; }
  .bey p { max-width: 34rem; margin: 0.8rem 0 1.5rem; color: var(--ink); font-size: 1.15rem; }
  .row { display: flex; align-items: center; gap: clamp(1.5rem, 5vw, 4rem); }
  .row img { flex: none; transform: rotate(-4deg); }
  .who { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: clamp(2rem, 6vw, 5rem); }
  .who h2 { margin-bottom: 0.6rem; }
  @media (max-width: 720px) { .row { flex-direction: column; align-items: flex-start; } .row img { width: 170px; height: auto; } .who { grid-template-columns: minmax(0, 1fr); } }
</style>
