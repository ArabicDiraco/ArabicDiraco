<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { invalidateAll } from '$app/navigation';
  import AddressCheck from '$lib/components/homenet/AddressCheck.svelte';
  import HomeCard from '$lib/components/homenet/HomeCard.svelte';
  import { fast, speedLine } from '$lib/components/homenet/speed';
  import MarketNote from '$lib/components/MarketNote.svelte';
  import Questions from '$lib/components/Questions.svelte';
  import SceneHero from '$lib/components/SceneHero.svelte';
  import Steps from '$lib/components/Steps.svelte';
  import Tiles from '$lib/components/Tiles.svelte';
  import { comma, media, t, tx } from '$lib/i18n';
  import type { PageData } from './$types';

  export let data: PageData;

  let another = false;
  const usd = (cents: number) => `$${(cents / 100).toFixed(2).replace(/\.00$/, '')}`;
  const TINTS = ['var(--yellow)', '#a9d7fb', '#5fd6b4', '#ff8a6e'];

  const steps = [
    { name: tx('Check your address'), text: tx('You get the answer at once: yes, not yet, or no.') },
    { name: tx('Choose and pay'), text: tx('We send a SIM for your router, and a router if you need one.') },
    { name: tx('Plug it in'), text: tx('Switch the SIM on in your account, and connect your phone, TV and laptop.') }
  ];
  const questions = [
    { q: tx('Do I need a cable or a technician?'), a: tx('No. The router uses the 5G network. Plug it in near a window and connect to its Wi-Fi.') },
    { q: tx('How fast is it at my address?'), a: tx('The speed on the package is the most you can get. Walls, your floor and how busy the network is make a difference.') },
    { q: tx('Why do I have to wait in line?'), a: tx('An area has room for a number of homes, so it stays fast for everybody. When there’s room again, whoever asked first is next, and you hear it by itself.') },
    { q: tx('Can I take it with me when I move?'), a: tx('Yes. Check your new address on this page. If it’s a yes, you move your line there: same SIM, same router, same days.') },
    { q: tx('Does it renew by itself?'), a: tx('No. You pay for one period at a time and renew when you want.') },
    { q: tx('Can I have HomeNet and a phone plan together?'), a: tx('Yes. All your lines are in one account, each with its own data and end date.') }
  ];
  const tiles = [
    { sticker: '/stickers/full-bars.svg', href: '/plans', color: 'var(--yellow)', name: tx('Data for your phone'), text: tx('For at home and abroad, in the same account.'), action: tx('See plans') },
    { sticker: '/stickers/call-me.svg', href: '/shop', color: '#a9d7fb', name: tx('Need a phone?'), text: tx('5G phones, routers, chargers and earbuds.'), action: tx('Open the shop') },
    { sticker: '/stickers/paid.svg', href: '/business', color: '#5fd6b4', name: tx('Internet for your office'), text: tx('Order it on your company’s account, next to the lines of your team.'), action: tx('Telebey for business') }
  ];

  // A payment is usually in at once. When it isn't, this page keeps looking for two minutes.
  onMount(() => {
    let left = 30;
    let timer: ReturnType<typeof setTimeout>;
    const again = async () => {
      if (!data.homes.some((h) => h.order?.status === 'processing' && (data.paying.includes(h.order.id) || data.justPaid === h.order.id)) || left-- <= 0) return;
      await invalidateAll().catch(() => {});
      timer = setTimeout(again, 4000);
    };
    timer = setTimeout(again, 4000);
    return () => clearTimeout(timer);
  });

  async function checked(id: string) {
    another = false;
    await invalidateAll();
    await tick();
    document.getElementById(id)?.scrollIntoView({ block: 'start' });
  }
</script>

<svelte:head>
  <title>{$t('HomeNet, 5G internet at home | Telebey')}</title>
  <meta name="description" content={$t('Home internet without a cable. Check your address, choose a package and plug in the router. You see at once whether HomeNet can come to you.')} />
</svelte:head>

{#if data.homes.length > 0}
  <div class="tb-container mine">
    <div class="row-head">
      <h1>{$t('Your HomeNet')}</h1>
      {#if data.market.open && !another}<button type="button" class="btn btn--soft btn--small" on:click={() => (another = true)}>{$t('Another address')}</button>{/if}
    </div>
    <MarketNote />
    {#if another}
      <section class="panel other">
        <h2>{$t('Another address')}</h2>
        <AddressCheck areas={data.areas} countries={data.countries} onSale={data.packages.length > 0} companies={data.companies} signedIn on:done={(e) => checked(e.detail.id)} />
      </section>
    {/if}
    {#each data.homes as home (home.id)}<HomeCard {home} {data} />{/each}
  </div>
{:else}
  <SceneHero picture={$media('homenet.head', '/scenes/homenet-wide.webp')}>
    <h1>{$t('Home internet without a cable')}</h1>
    <p>{$t('Plug in a 5G router and your home is online. First see if we can come to you.')}</p>
    <div class="check">
      <MarketNote />
      {#if data.market.open}
        <AddressCheck areas={data.areas} countries={data.countries} onSale={data.packages.length > 0} companies={data.companies} signedIn={!!data.user} on:done={(e) => checked(e.detail.id)} />
      {/if}
    </div>
  </SceneHero>
{/if}

<div class="tb-container parts">
  <section id="packages">
    <div class="row-head"><h2>{$t('What does it cost?')}</h2></div>
    {#if data.packages.length > 0}
      <ul class="prices">
        {#each data.packages as p, i (p.id)}
          <li>
            <div class="art" style:background={TINTS[i % TINTS.length]}>
              <b><bdi>{p.speed ? fast($t, p.speed.down, p.speed.downUnit) : $t(p.dataLabel)}</bdi></b>
            </div>
            <div class="box">
              <h3>{$t(p.name)}</h3>
              <p>{#if p.speed}{speedLine($t, p.speed)}{$comma}{/if}<bdi>{$t(p.dataLabel)}</bdi></p>
              {#if p.features.length > 0}<ul>{#each p.features as f (f)}<li>{$t(f)}</li>{/each}</ul>{/if}
              <div class="price"><strong><bdi>{usd(p.priceCents)}</bdi></strong> {$t('for {n} days', { n: p.days })}</div>
            </div>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="none">{$t('There’s no price yet. Check your address and get in line: you see the price before you order anything, and until then it costs nothing.')}</p>
    {/if}
  </section>

  <div class="halves">
    <Steps title={$t('Online in three steps')} {steps} />
    <Questions title={$t('Before you order')} {questions} />
  </div>

  <Tiles title={$t('More from Telebey')} {tiles} />
</div>

<style>
  .mine { display: grid; gap: 1.25rem; padding-top: clamp(2rem, 5vw, 3.25rem); }
  .mine .row-head { margin-bottom: 0.25rem; align-items: center; }
  .mine .row-head .btn { flex: none; white-space: nowrap; }
  .mine h1 { font-size: clamp(2.1rem, 4.6vw, 3.2rem); }
  .other { display: grid; gap: 1rem; max-width: 34rem; }
  .check { display: grid; margin-top: 1.1rem; }
  .check :global(.note) { margin: 0; }

  .parts { display: grid; gap: clamp(3rem, 6vw, 4.75rem); padding-block: clamp(2.5rem, 5vw, 4rem) clamp(3rem, 6vw, 4.75rem); }
  .parts > * { min-width: 0; }
  .none { max-width: 40rem; font-size: 1.15rem; }

  .prices { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(17rem, 100%), 23rem)); gap: 1.5rem 1.25rem; margin: 0; padding: 0; list-style: none; }
  .prices > li { display: flex; flex-direction: column; }
  .art { display: grid; place-items: center; height: 13rem; padding: 0 1rem 2.75rem; border-radius: var(--r-l); }
  .art b { font-family: var(--font-display); font-weight: 900; font-size: 3.4rem; line-height: 1; letter-spacing: -0.03em; color: var(--ink); text-align: center; }
  .box { position: relative; flex: 1; display: flex; flex-direction: column; margin: -3.5rem 0.85rem 0; padding: 1.35rem 1.4rem; border-radius: 20px; background: #fff; box-shadow: 0 18px 44px -18px rgb(16 32 58 / 0.28), 0 0 0 1px rgb(16 32 58 / 0.05); }
  .box h3 { font-size: 1.45rem; }
  .box p { margin-top: 0.45rem; }
  .box ul { margin: 0.6rem 0 0; padding-inline-start: 1.1rem; }
  .price { margin-top: auto; padding-top: 1rem; color: var(--ink); font-weight: 600; }
  .price strong { font-family: var(--font-display); font-weight: 900; font-size: 2.1rem; line-height: 1; letter-spacing: -0.03em; }

  .halves { display: grid; gap: clamp(3rem, 6vw, 4.75rem) clamp(2rem, 6vw, 5rem); }
  @media (min-width: 861px) { .halves { grid-template-columns: minmax(0, 1fr) minmax(0, 1.45fr); } }
</style>
