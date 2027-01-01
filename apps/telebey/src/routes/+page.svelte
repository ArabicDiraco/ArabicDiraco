<script lang="ts">
  import AppPhone from '$lib/components/AppPhone.svelte';
  import CountryFinder from '$lib/components/CountryFinder.svelte';
  import DealFilm from '$lib/components/DealFilm.svelte';
  import Offer from '$lib/components/Offer.svelte';
  import PlanPicker from '$lib/components/PlanPicker.svelte';
  import { lowestPrice, PLAN_TONES } from '$lib/data/telebey';
  import { l, media, shown, t, tx } from '$lib/i18n';
  import { PLACES } from '$lib/menu';
  import type { PageData } from './$types';

  export let data: PageData;

  // The photo is what everybody sees. The film with the deals can be chosen in Admin.
  const PHOTO = '/photos/personal-wide.webp', FILM = '/film/wide.mp4';
  const HOME_IDS = ['plan-uae', 'plan-saudi', 'plan-gcc', 'plan-europe'];
  $: banner = $media('home.banner', PHOTO);
  $: price = lowestPrice(data.plans);
  $: featuredPlans = (() => {
    const pickedHome = HOME_IDS.map((id) => data.plans.find((p) => p.id === id)).filter(
      (p): p is (typeof data.plans)[number] => Boolean(p)
    );
    const list = pickedHome.length >= 4 ? pickedHome : data.plans.slice(0, 4);
    return list.map((p, i) => ({ ...p, tone: PLAN_TONES[i % PLAN_TONES.length] }));
  })();
  // The ad is about the UAE, so it only shows while we sell that plan.
  $: uae = data.plans.find((p) => p.id === 'plan-uae');
  let picked: string | undefined;

  const screens = [
    { slot: 'app.data', picture: '/app/data.webp', name: tx('My data'), text: tx('What’s left on every line.'), tint: '#fff1c4' },
    { slot: 'app.use', picture: '/app/use.webp', name: tx('Data use'), text: tx('By day, week and month, and by country.'), tint: '#d9edfe' },
    { slot: 'app.plans', picture: '/app/plans.webp', name: tx('Plans'), text: tx('Pick one, or renew the one you have.'), tint: '#ffe0d8' },
    { slot: 'app.shop', picture: '/app/shop.webp', name: tx('Shop'), text: tx('Phones, routers and accessories.'), tint: '#d2f4ea' }
  ];

  const more = [
    { slot: 'home.internet', sticker: '/stickers/wifi-up.svg', href: '/homenet', color: 'var(--yellow)', name: tx('Home internet, no cable'), text: tx('HomeNet runs on 5G. Plug in the router and connect your home. See right away if we can come to you.'), action: tx('Check my address') },
    { slot: 'home.shop', sticker: '/stickers/call-me.svg', href: '/shop', color: '#a9d7fb', name: tx('Need a phone?'), text: tx('5G phones, routers, chargers and earbuds.'), action: tx('Open the shop') },
    { slot: 'home.business', sticker: '/stickers/paid.svg', href: '/business', color: '#5fd6b4', name: tx('Lines for your whole team'), text: tx('Open a company account yourself. Order, renew and stop everybody’s lines in one place.'), action: tx('Telebey for business') }
  ];

  const steps = [
    { name: tx('Choose a plan'), text: tx('Order online. You pay for one period at a time.') },
    { name: tx('Get your SIM'), text: tx('It’s linked to your account before it leaves us.') },
    { name: tx('Go online'), text: tx('Put the SIM in your phone and press Switch on in your account.') }
  ];

  const faqs = [
    { q: tx('Can I keep my phone?'), a: tx('Yes, if it isn’t locked to another network. Choose a plan, put your Telebey SIM in the phone and switch it on in your account.') },
    { q: tx('Am I tied to a contract?'), a: tx('No. You pay for one period at a time and renew when you want.') },
    { q: tx('How do I get internet at home?'), a: tx('Fill in your address on the HomeNet page. You see at once if we can come to you, and then you choose a package.') },
    { q: tx('Where do I see how much data I’ve used?'), a: tx('Sign in and open Lines and data. Every line on your account is listed with its own total.') }
  ];

  const pack = ['karak', 'yalla', 'habibi', 'no-signal', 'landed', 'hot', 'one-percent', 'love'];
</script>

<svelte:head>
  <title>{data.site?.defaultSeoTitle || $t('Telebey | Telecom eSIM for UAE, Saudi Arabia & Travel')}</title>
  <meta
    name="description"
    content={data.site?.defaultSeoDescription ||
      $t('Telebey telecom eSIM for UAE, Saudi Arabia, GCC, Europe and global travel. Instant QR install, usage tracking, and easy top-ups.')}
  />
</svelte:head>

{#if $shown('home.banner')}
<section class="hero">
  <DealFilm plans={featuredPlans} own={banner === FILM ? '' : banner} to={$shown('home.picker') ? '#deals' : $l('/plans')} on:pick={(e) => (picked = e.detail)} />
  <div class="tb-container">
    <div class="say">
      <h1>{$t('Telecom eSIM.')}{' '}<br />{$t('UAE, Saudi & travel.')}</h1>
      {#if price !== null}<p>{$t('Instant eSIM packages for UAE, Saudi Arabia, GCC, Europe & global travel from ${price}.', { price })}</p>{/if}
      <div class="btn-row">
        <a href={$l('/plans')} class="btn btn--ink">{$t('See eSIM packages')}</a>
        <a href={$l('/activate')} class="btn btn--soft">{$t('Install eSIM QR')}</a>
      </div>
    </div>
  </div>
</section>
{/if}

<div class="tb-container parts">
  {#if featuredPlans.length > 0 && $shown('home.picker')}
    <section id="deals">
      <div class="row-head">
        <h2>{$t('Pick your data, see the price')}</h2>
        <a href={$l('/plans')}>{$t('See all plans')}</a>
      </div>
      <PlanPicker plans={featuredPlans} bind:picked />
    </section>
  {/if}

  {#if $shown('home.around')}
    <nav aria-labelledby="around">
      <div class="row-head">
        <h2 id="around">{$t('Around Telebey')}</h2>
        <a href={$l('/about')}>{$t('About us')}</a>
      </div>
      <ul class="around">
        {#each PLACES as p (p.href)}
          <li><a href={$l(p.href)}><img src="/stickers/menu/{p.sticker}.svg" alt="" width="104" height="96" loading="lazy" />{$t(p.label)}</a></li>
        {/each}
      </ul>
    </nav>
  {/if}

  {#if uae && $shown('home.offer')}<Offer plan={uae} />{/if}

  {#if data.countries.length > 0 && $shown('home.countries')}
    <section id="countries">
      <div class="row-head">
        <h2>{$t('Will it work where you’re going?')}</h2>
        <a href={$l('/countries')}>{$t('All countries')}</a>
      </div>
      <CountryFinder countries={data.countries} swipe />
    </section>
  {/if}

  {#if data.storefront.categoryGroups.length > 0}
    <section id="store-categories">
      <div class="row-head">
        <h2>{$t('Shop electronics & telecom by category')}</h2>
        <a href={$l('/categories')}>{$t('All categories')}</a>
      </div>
      <div class="cat-strip swipe-row">
        {#each data.storefront.categoryGroups as cg (cg.slug)}
          <a href={$l(`/categories/${cg.slug}`)} class="cat-pill">
            <strong>{$t(cg.name)}</strong>
            <span>{cg.publishedCount > 0 ? $t('{n} live', { n: cg.publishedCount }) : $t('Explore')}</span>
          </a>
        {/each}
      </div>
    </section>
  {/if}

  {#if data.storefront.featured.length > 0}
    <section id="featured-products">
      <div class="row-head">
        <h2>{$t('Featured devices & new arrivals')}</h2>
        <a href={$l('/shop')}>{$t('Open the shop')}</a>
      </div>
      <div class="home-prod-grid">
        {#each data.storefront.featured as p (p.id)}
          <a href={$l(p.productPath)} class="home-prod-card">
            <div class="home-prod-img"><img src={p.image} alt={p.name} width="320" height="320" loading="lazy" /></div>
            <small>{p.brandName} · {$t(p.categoryName)}</small>
            <h3>{$t(p.name)}</h3>
            {#if p.commercialReady && p.priceCents > 0}
              <strong>${(p.priceCents / 100).toFixed(2)}</strong>
            {:else}
              <strong style="font-size:0.86rem;color:var(--ink-muted,#64748b);">{$t('Coming soon · View specs')}</strong>
            {/if}
          </a>
        {/each}
      </div>
    </section>
  {/if}

  {#if data.storefront.bestSellers.length > 0}
    <section id="best-sellers">
      <div class="row-head">
        <h2>{$t('Best sellers')}</h2>
        <a href={$l('/shop')}>{$t('See all products')}</a>
      </div>
      <div class="home-prod-grid">
        {#each data.storefront.bestSellers as p (p.id)}
          <a href={$l(p.productPath)} class="home-prod-card">
            <div class="home-prod-img"><img src={p.image} alt={p.name} width="320" height="320" loading="lazy" /></div>
            <small>{p.brandName}</small>
            <h3>{$t(p.name)}</h3>
            <strong>${(p.priceCents / 100).toFixed(2)}</strong>
          </a>
        {/each}
      </div>
    </section>
  {/if}

  {#if $shown('home.app')}
    <section>
      <div class="row-head">
        <h2>{$t('Telebey on your iPhone')}</h2>
        <a href={$l('/app')}>{$t('See the app')}</a>
      </div>
      <ul class="shelf swipe-row">
        {#each screens as s (s.slot)}
          <li>
            <a href={$l('/app')}>
              <div class="shot" style:background={s.tint}><AppPhone src={$media(s.slot, s.picture)} alt={$t('The app: {screen}', { screen: $t(s.name) })} sizes="220px" /></div>
              <h3>{$t(s.name)}</h3>
              <p>{$t(s.text)}</p>
            </a>
          </li>
        {/each}
      </ul>
      <p class="note">
        {#if data.appStoreUrl}<a class="link" href={data.appStoreUrl} target="_blank" rel="noopener noreferrer">{$t('Download on the App Store')}</a>{:else}{$t('Coming soon to the App Store')}. {$t('The finished app may look a little different.')}{/if}
      </p>
    </section>
  {/if}

  {#if $shown('home.tiles')}
    <section>
      <div class="row-head"><h2>{$t('More from Telebey')}</h2></div>
      <ul class="more">
        {#each more as m (m.slot)}
          <li>
            <a href={$l(m.href)}>
              <div class="art" style:background={m.color}><img src={$media(m.slot, m.sticker)} alt="" width="220" height="220" loading="lazy" /></div>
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
  {/if}

  {#if $shown('home.steps') || $shown('home.questions')}
    <div class="halves" class:both={$shown('home.steps') && $shown('home.questions')}>
      {#if $shown('home.steps')}
        <section class="steps">
          <div class="row-head">
            <h2>{$t('Bring your own phone in three steps')}</h2>
          </div>
          <ol>
            {#each steps as s, i (s.name)}
              <li><span aria-hidden="true">{i + 1}</span><div><h3>{$t(s.name)}</h3><p>{$t(s.text)}</p></div></li>
            {/each}
          </ol>
          <a class="btn btn--ink" href={$l('/activate')}>{$t('Switch on your SIM')}</a>
        </section>
      {/if}
      {#if $shown('home.questions')}
        <section>
          <div class="row-head">
            <h2>{$t('Before you switch')}</h2>
            <a href={$l('/help')}>{$t('Help center')}</a>
          </div>
          {#each faqs as f (f.q)}
            <details><summary>{$t(f.q)}</summary><p>{$t(f.a)}</p></details>
          {/each}
        </section>
      {/if}
    </div>
  {/if}
</div>

{#if $shown('home.stickers')}
<section class="pack">
  <div class="tb-container">
    <div class="row-head">
      <h2>{$t('Meet Bey. Take the stickers.')}</h2>
      <a href={$l('/stickers')}>{$t('All stickers')}</a>
    </div>
    <div class="strip swipe-row" aria-hidden="true">
      {#each pack as id}<img src="/stickers/{id}.svg" alt="" width="150" height="150" loading="lazy" />{/each}
    </div>
  </div>
</section>
{/if}

<style>
  /* The card lies over the film. */
  .say { position: relative; margin: -1.75rem calc(var(--gutter) * -1) 0; padding: 1.35rem var(--gutter) 0; border-radius: 28px 28px 0 0; background: var(--paper); }
  .say h1 { font-size: clamp(2rem, 10.4vw, 3.9rem); font-weight: 900; }
  :global([dir='rtl']) .say h1 { font-size: clamp(1.8rem, 9.2vw, 3.6rem); line-height: 1.24; }
  .say p { margin: 0.7rem 0 0; color: var(--ink); font-size: 1.15rem; }
  .say .btn-row { flex-wrap: nowrap; gap: 0.5rem; margin-top: 1.15rem; }
  .say .btn { flex: 1 1 auto; padding-inline: 0.6rem; }
  @media (min-width: 861px) {
    .hero { position: relative; margin-bottom: 2.5rem; }
    .hero > .tb-container { position: absolute; inset: auto 0 -2.5rem; }
    .say { width: clamp(20rem, 40vw, 30.5rem); margin: 0; padding: clamp(1.1rem, 2.6vw, 2.1rem); border-radius: var(--r-l); box-shadow: 0 18px 44px -18px rgb(16 32 58 / 0.28), 0 0 0 1px rgb(16 32 58 / 0.05); }
    .say h1 { font-size: clamp(2rem, 4.1vw, 3.15rem); }
    .say .btn { padding-inline: 0.4rem; font-size: clamp(0.9rem, 1.45vw, 1rem); }
    :global([dir='rtl']) .say h1 { font-size: clamp(1.8rem, 3.7vw, 2.9rem); }
  }

  .parts { display: grid; gap: clamp(3rem, 6vw, 4.75rem); padding-block: clamp(2.5rem, 5vw, 4rem) clamp(3rem, 6vw, 4.75rem); }
  .parts > * { min-width: 0; }
  .around, .more, .steps ol { margin: 0; padding: 0; list-style: none; }
  .shelf { margin-block: 0; list-style: none; }

  .around { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 1.4rem 0.75rem; }
  .around a { display: grid; justify-items: center; gap: 0.6rem; color: var(--ink); font-weight: 600; line-height: 1.2; text-align: center; }
  .around img { width: 6.5rem; max-width: 90%; transition: transform 180ms ease; }
  .around a:hover img { transform: rotate(-5deg) scale(1.04); }

  .shelf a { display: block; color: var(--ink); }
  .shot { display: grid; justify-items: center; align-items: start; height: 22.5rem; padding: 1.35rem 1.25rem 0; border-radius: var(--r-l); overflow: hidden; }
  .shot :global(.phone) { width: min(100%, 13rem); padding: 5px; border-radius: 35px; transition: transform 220ms ease; }
  .shot :global(.phone img) { border-radius: 30px; }
  .shelf a:hover :global(.phone) { transform: translateY(-6px); }
  .shelf h3 { margin-top: 0.95rem; font-size: 1.25rem; }
  .shelf p { margin-top: 0.25rem; color: var(--muted); }
  .note { margin-top: 1.35rem; color: var(--muted); }

  .more { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1.5rem 1.25rem; }
  .more a { display: flex; flex-direction: column; height: 100%; color: var(--ink); }
  .art { display: grid; place-items: center; height: 17.5rem; padding-bottom: 2.75rem; border-radius: var(--r-l); }
  .art img { width: 12.5rem; transition: transform 200ms ease; }
  .more a:hover .art img { transform: rotate(-5deg); }
  .box { position: relative; flex: 1; display: flex; flex-direction: column; align-items: flex-start; margin: -3.5rem 0.85rem 0; padding: 1.35rem 1.4rem; border-radius: 20px; background: #fff; box-shadow: 0 18px 44px -18px rgb(16 32 58 / 0.28), 0 0 0 1px rgb(16 32 58 / 0.05); }
  .box h3 { font-size: 1.45rem; }
  .box p { margin: 0.55rem 0 0.9rem; color: var(--text); }
  .box span { margin-top: auto; color: var(--deep); font-weight: 700; }
  .more a:hover .box span { text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 4px; }

  .halves { display: grid; gap: clamp(3rem, 6vw, 4.75rem) clamp(2rem, 6vw, 5rem); }
  .halves > * { min-width: 0; }
  .steps ol { display: grid; gap: 1.1rem; }
  .steps .btn { margin-top: 1.6rem; }
  .steps li { display: grid; grid-template-columns: 4.75rem 1fr; gap: 1.1rem; align-items: center; }
  .steps li > span { display: grid; place-items: center; height: 4.75rem; border-radius: var(--r-m); background: #fff1c4; color: var(--ink); font-family: var(--font-display); font-weight: 900; font-size: 2.4rem; line-height: 1; }
  .steps li:nth-child(2) > span { background: #ffe0d8; }
  .steps li:nth-child(3) > span { background: #d2f4ea; }
  .steps p { margin-top: 0.2rem; }
  details { border-bottom: 1.5px solid var(--line); }
  summary { margin-inline-start: 1.3rem; padding: 1.15rem 0; list-style-position: outside; font-family: var(--font-display); font-weight: 700; font-size: 1.25rem; color: var(--ink); cursor: pointer; }
  details p { margin-inline-start: 1.3rem; padding: 0 0 1.25rem; max-width: 38rem; }

  .pack { background: #ff8a6e; padding-block: clamp(2.25rem, 4.5vw, 3.5rem); }
  .pack .row-head > a { color: var(--ink); text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 4px; }
  .strip img { height: auto; }
  .strip img:nth-child(odd) { transform: rotate(-4deg); }
  .strip img:nth-child(even) { transform: rotate(4deg) translateY(6px); }

  @media (min-width: 861px) {
    .shelf { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 1.25rem; padding: 0; }
    .halves.both { grid-template-columns: minmax(0, 1fr) minmax(0, 1.45fr); }
    .strip { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 0.75rem; }
    .strip img { width: 100%; }
  }
  @media (max-width: 860px) {
    .around { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .around a { font-size: clamp(0.8rem, 3.6vw, 0.94rem); }
    .shelf { gap: 1rem; }
    .shelf li { width: 15rem; }
    .strip { gap: 0.9rem; }
    .strip img { width: 7.75rem; }
  }
  @media (max-width: 760px) {
    .more { grid-template-columns: minmax(0, 1fr); gap: 2rem; }
    .art { height: 14rem; }
    .art img { width: 10rem; }
  }
  .cat-strip { display: flex; gap: 0.65rem; overflow-x: auto; padding-bottom: 0.25rem; }
  .cat-pill { flex: 0 0 auto; display: grid; gap: 0.15rem; min-width: 148px; padding: 0.9rem 1.1rem; border-radius: var(--r-m, 16px); background: #fff; border: 1px solid rgba(15, 23, 42, 0.09); color: var(--ink); text-decoration: none; transition: border-color 0.15s ease, transform 0.15s ease; }
  .cat-pill:hover { border-color: var(--brand, #1479ff); transform: translateY(-2px); }
  .cat-pill strong { font-size: 0.98rem; }
  .cat-pill span { font-size: 0.78rem; color: var(--ink-muted, #64748b); font-weight: 600; }
  .home-prod-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 1rem; }
  .home-prod-card { background: #fff; border: 1px solid rgba(15, 23, 42, 0.09); border-radius: var(--r-l, 18px); padding: 0.95rem; display: grid; gap: 0.35rem; align-content: start; text-decoration: none; color: var(--ink); transition: border-color 0.15s ease, transform 0.15s ease; }
  .home-prod-card:hover { border-color: var(--brand, #1479ff); transform: translateY(-2px); }
  .home-prod-img { background: #f8fafc; border-radius: 12px; padding: 0.75rem; margin-bottom: 0.25rem; }
  .home-prod-img img { width: 100%; aspect-ratio: 1 / 1; object-fit: contain; display: block; }
  .home-prod-card small { font-size: 0.74rem; font-weight: 700; color: var(--brand, #1479ff); text-transform: uppercase; letter-spacing: 0.03em; }
  .home-prod-card h3 { margin: 0; font-size: 0.98rem; line-height: 1.3; }
  .home-prod-card strong { font-family: var(--font-display); font-size: 1.15rem; font-weight: 800; }
</style>
