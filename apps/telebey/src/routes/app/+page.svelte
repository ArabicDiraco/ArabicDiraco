<script lang="ts">
  import { l, media, t, tx } from '$lib/i18n';
  import AppPhone from '$lib/components/AppPhone.svelte';
  import AppStoreLink from '$lib/components/AppStoreLink.svelte';
  import type { PageData } from './$types';

  export let data: PageData;

  const pack = ['habibi', 'karak', 'yalla', 'love', 'landed', 'typing', 'one-percent', 'hot'];
  $: appId = /\/id(\d+)/.exec(data.appStoreUrl)?.[1];
  $: screen = (name: string) => $t('The app: {screen}', { screen: $t(name) });
</script>

<svelte:head>
  <title>{$t('iPhone app | Telebey')}</title>
  <meta name="description" content={$t('The Telebey app for iPhone: see your data, switch on a SIM, renew, shop and get help.')} />
  {#if appId}<meta name="apple-itunes-app" content="app-id={appId}" />{/if}
</svelte:head>

<div class="page">
  <section class="hero">
    <div class="tb-container hero-in">
      <div class="hero-text">
        <h1>{$t('Telebey on your iPhone')}</h1>
        <p>{$t('Check your data, switch on a SIM and get help, all in one app.')}</p>
        <AppStoreLink url={data.appStoreUrl} />
      </div>
      <div class="hero-pic">
        <div class="cut"><AppPhone lazy={false} sizes="310px" src={$media('app.data', '/app/data.webp')} alt={screen(tx('My data'))} /></div>
        <img class="wave" src="/stickers/hello.svg" alt="" width="200" height="200" />
      </div>
    </div>
  </section>

  <section class="tb-container split">
    <div class="text">
      <h2>{$t('See what’s left')}</h2>
      <p>{$t('Every line shows its data, the days left and your use by day. Top up or renew before it runs out.')}</p>
      <a class="link" href={$l('/manage-data')}>{$t('Lines and data')}</a>
    </div>
    <div class="stage">
      <div class="cut"><AppPhone sizes="310px" src={$media('app.use', '/app/use.webp')} alt={screen(tx('Data use'))} /></div>
      <div class="note" aria-hidden="true">
        <img src="/brand/telebey-icon.svg" alt="" width="40" height="40" />
        <span><b>{$t('Most of your data is used')}</b>{$t('Renew before it runs out.')}</span>
      </div>
    </div>
  </section>

  <section class="tb-container split flip">
    <div class="text">
      <h2>{$t('Choose a plan')}</h2>
      <p>{$t('Pick how much data you want and where we should send the SIM.')}</p>
      <a class="link" href={$l('/plans')}>{$t('See plans')}</a>
    </div>
    <div class="stage stage--mint">
      <div class="cut"><AppPhone sizes="310px" src={$media('app.plans', '/app/plans.webp')} alt={screen(tx('Plans'))} /></div>
    </div>
  </section>

  <section class="night">
    <div class="tb-container night-in">
      <div class="text">
        <h2>{$t('No password to steal')}</h2>
        <p>{$t('Confirm with your face or fingerprint in the AUTHENTIC app. There’s no password.')}</p>
        <p>{$t('You can also lock Telebey with Face ID, so only you can open it.')}</p>
      </div>
      <div class="hero-pic">
        <div class="cut"><AppPhone sizes="310px" src={$media('app.signin', '/app/signin.webp')} alt={screen(tx('Sign in'))} /></div>
      </div>
    </div>
  </section>

  <section class="tb-container split">
    <div class="text">
      <h2>{$t('Switch on your SIM')}</h2>
      <p>{$t('Put the SIM in your phone, open the line and tap Switch on.')}</p>
      <a class="link" href={$l('/activate')}>{$t('Switch on a SIM')}</a>
    </div>
    <div class="stage stage--blue">
      <div class="cut"><AppPhone sizes="310px" src={$media('app.switch', '/app/switch.webp')} alt={screen(tx('Switch on a SIM'))} /></div>
      <img class="bars" src="/stickers/full-bars.svg" alt="" width="200" height="200" loading="lazy" />
    </div>
  </section>

  <section class="tb-container pair">
    <div class="tile tile--coral">
      <h2>{$t('Shop')}</h2>
      <p>{$t('Buy phones, routers and accessories, then follow the delivery.')}</p>
      <a class="link" href={$l('/shop')}>{$t('Open the shop')}</a>
      <div class="cut"><AppPhone sizes="310px" src={$media('app.shop', '/app/shop.webp')} alt={screen(tx('Shop'))} /></div>
    </div>
    <div class="tile">
      <h2>{$t('Get help')}</h2>
      <p>{$t('Lost your phone? Block the SIM from the app on another phone. Support gets a message right away.')}</p>
      <a class="link" href={$l('/mail')}>{$t('Message support')}</a>
      <div class="cut"><AppPhone sizes="310px" src={$media('app.help', '/app/help.webp')} alt={screen(tx('Get help'))} /></div>
    </div>
  </section>

  <section class="say">
    <div class="tb-container">
      <h2>{$t('Say it with Bey')}</h2>
      <p>{$t('The app comes with 16 stickers for Messages.')} <a class="link" href={$l('/stickers')}>{$t('See all the stickers')}</a></p>
    </div>
    <div class="belt" aria-hidden="true">
      <div class="belt-in">
        {#each [...pack, ...pack] as id}<img src="/stickers/{id}.svg" alt="" width="180" height="180" loading="lazy" />{/each}
      </div>
    </div>
  </section>

  <section class="tb-container">
    <div class="end">
      <img src="/brand/telebey-icon.svg" alt="" width="112" height="112" loading="lazy" />
      <h2>{$t('Get the app')}</h2>
      <AppStoreLink url={data.appStoreUrl} />
      <p>{$t('For iPhones with iOS 18 or later, in English and Arabic.')}{#if !data.appStoreUrl}{' '}{$t('The finished app may look a little different.')}{/if}</p>
      <p>{$t('On another phone?')} <a href={$l('/account')}>{$t('Use your account on this website')}</a></p>
    </div>
  </section>
</div>

<style>
  .page { --gap: clamp(4.5rem, 10vw, 8.5rem); display: grid; gap: var(--gap); padding-bottom: var(--gap); overflow-x: clip; }
  .page > * { min-width: 0; }
  h1 { font-size: clamp(3rem, 7.4vw, 6rem); }
  h2 { font-size: clamp(2.3rem, 5vw, 4rem); line-height: 1; }
  :global([dir='rtl']) .page :is(h1, h2) { line-height: 1.3; }
  p { font-size: clamp(1.1rem, 1.6vw, 1.3rem); }
  .text { display: grid; justify-items: start; gap: 1.25rem; max-width: 30rem; }

  /* A phone that rises out of the bottom edge of its panel. */
  .cut { display: grid; justify-items: center; width: 100%; height: clamp(24rem, 44vw, 33rem); overflow: hidden; }
  .cut > :global(.phone) { width: min(76%, 310px); }

  .hero { background: var(--yellow); }
  .hero-in, .night-in { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 2rem; align-items: center; }
  .hero-in { padding-top: clamp(2rem, 5vw, 4rem); }
  .hero-text { display: grid; justify-items: start; gap: 1.5rem; padding-bottom: clamp(2rem, 5vw, 4rem); }
  .hero-text p { max-width: 27rem; color: var(--ink); }
  .hero-pic { position: relative; align-self: end; }
  .hero-pic .cut > :global(.phone) { width: min(78%, 340px); }
  .wave { position: absolute; inset-inline-start: -5rem; bottom: 1.5rem; width: clamp(110px, 14vw, 180px); }

  .split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr); gap: clamp(2rem, 7vw, 6rem); align-items: center; }
  .flip .text { order: 1; }
  .flip { grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); }
  .stage { position: relative; padding-top: clamp(2rem, 5vw, 4rem); border-radius: clamp(24px, 4vw, 44px); background: #cfe6fc; }
  .stage--mint { background: #c4eee1; }
  .stage--blue { background: var(--blue); }
  .note { position: absolute; inset-inline: 0; bottom: 14%; display: flex; align-items: center; gap: 0.75rem; width: min(88%, 23rem); margin-inline: auto; padding: 0.8rem 1rem; border-radius: 22px; background: #fff; box-shadow: 0 12px 34px rgb(16 32 58 / 0.2); color: var(--text); font-size: 0.97rem; line-height: 1.3; }
  .note img { flex: none; }
  .note span { display: grid; }
  .note b { color: var(--ink); }
  .bars { position: absolute; inset-inline-end: 0.75rem; bottom: 1.25rem; width: clamp(80px, 10vw, 130px); }

  .night { background: var(--ink); color: #dbe6f5; }
  .night h2 { color: #fff; }
  .night .text { padding-block: 3rem; }
  /* The phone's own edge is as dark as this section. */
  .night .cut > :global(.phone) { background: #35507c; }
  .night .cut { margin-top: clamp(2rem, 5vw, 4rem); }

  .pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.5rem; }
  .tile { display: grid; grid-template-rows: auto 1fr auto auto; justify-items: start; gap: 0.9rem; padding: clamp(1.75rem, 4vw, 3rem) clamp(1.5rem, 4vw, 3rem) 0; border-radius: clamp(24px, 4vw, 44px); background: #cfe6fc; color: var(--ink); }
  .tile--coral { background: #ffd3c8; }
  .tile .link { color: var(--ink); }
  .tile .cut { height: clamp(20rem, 34vw, 26rem); margin-top: 1.25rem; }

  .say { text-align: center; }
  .say p { margin-top: 1rem; }
  .belt { margin-top: 2.5rem; overflow: hidden; direction: ltr; }
  .belt-in { display: flex; width: max-content; }
  .belt img { width: clamp(120px, 14vw, 180px); margin-inline-end: clamp(1.25rem, 3vw, 2.5rem); }

  .end { display: grid; justify-items: center; gap: 1rem; padding: clamp(3rem, 7vw, 5.5rem) 1.5rem; border-radius: clamp(24px, 4vw, 44px); background: var(--pale); text-align: center; }
  .end :global(.btn), .end :global(.soon) { margin-block: 0.5rem; }
  .end p { font-size: 1.05rem; }
  .end a { color: var(--deep); font-weight: 700; text-decoration: underline; text-underline-offset: 4px; }

  @media (prefers-reduced-motion: no-preference) {
    .belt-in { animation: belt 48s linear infinite; }
    .belt:hover .belt-in { animation-play-state: paused; }
    @supports (animation-timeline: view()) {
      .split .cut > :global(.phone), .night .cut > :global(.phone), .tile .cut > :global(.phone) { animation: rise linear both; animation-timeline: view(); animation-range: entry 0% cover 45%; }
    }
  }
  @keyframes belt { to { transform: translateX(-50%); } }
  @keyframes rise { from { transform: translateY(35%); } }

  @media (max-width: 760px) {
    .hero-in, .night-in, .split, .pair { grid-template-columns: minmax(0, 1fr); }
    .hero-text { justify-items: center; text-align: center; padding-bottom: 0; }
    .hero-text p { margin-inline: auto; }
    .flip .text { order: 0; }
    .night .text { padding-bottom: 0; }
    .cut, .tile .cut { height: 25rem; }
    .wave, .bars { display: none; }
  }
</style>
