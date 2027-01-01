<script lang="ts">
  import MarketNote from '$lib/components/MarketNote.svelte';
  import PlanSim from '$lib/components/PlanSim.svelte';
  import { codeOf, withThe } from '$lib/countries';
  import { lowestPrice } from '$lib/data/telebey';
  import { l, lang, t } from '$lib/i18n';
  import type { PageData } from './$types';

  export let data: PageData;

  $: name = $lang === 'en' ? withThe(data.country.name) : $t(data.country.name);
  $: from = lowestPrice(data.plans);
  $: code = codeOf(data.country.flag);
</script>

<svelte:head>
  <title>{$t('eSIM for {country} | Telebey', { country: name })}</title>
  <meta name="description" content={from ? $t('Mobile data in {country} from ${price}. Order online and add the eSIM to your own phone.', { country: name, price: from }) : $t('Mobile data in {country} from Telebey.', { country: name })} />
</svelte:head>

<section class="page-head page-head--blue">
  <div class="tb-container">
    <a class="back" href={$l('/countries')}>{$t('All countries')}</a>
    <div class="title">
      {#if code}<img src="/flags/{code}.svg" alt="" width="84" height="84" />{/if}
      <h1>{$t('Mobile data in {country}', { country: name })}</h1>
    </div>
    <p>{$t('Order online, add the eSIM to your own phone and keep your number on your other SIM.')}</p>
  </div>
</section>

<section class="section">
  <div class="tb-container">
    <MarketNote />
    {#if data.plans.length > 0}
      <h2>{$t('Plans that work here')}</h2>
      <div class="plans">{#each data.plans as plan (plan.id)}<PlanSim {plan} />{/each}</div>
    {:else}
      <div class="message">
        <img src="/stickers/typing.svg" alt="" />
        <h2>{$t('No plan for {country} right now', { country: name })}</h2>
        <p>{$t('Tell us when you travel and how much data you need.')}</p>
        <a class="btn" href={$l(`/mail?subject=${encodeURIComponent(`Travel coverage: ${data.country.name}`)}`)}>{$t('Message support')}</a>
      </div>
    {/if}
  </div>
</section>

<section class="section steps">
  <div class="tb-container">
    <h2>{$t('Before you fly')}</h2>
    <ol>
      <li><strong>{$t('Check your phone')}</strong><p>{$t('Dial *#06#. If you see a number called EID, your phone takes an eSIM.')}</p></li>
      <li><strong>{$t('Add the eSIM')}</strong><p>{$t('Do it on Wi-Fi and scan the code in your account.')} <a class="link" href={$l('/esim')}>{$t('See the steps')}</a></p></li>
      <li><strong>{$t('Turn on data roaming')}</strong><p>{$t('Do this for the Telebey line only. Without it you have no internet abroad.')}</p></li>
    </ol>
  </div>
</section>

<style>
  .back { color: var(--ink); font-weight: 700; text-decoration: underline; text-underline-offset: 4px; }
  .title { display: flex; align-items: center; gap: clamp(1rem, 2.5vw, 1.75rem); margin-top: 1.25rem; }
  .title img { flex: none; width: clamp(3.75rem, 9vw, 5.25rem); height: auto; border-radius: 50%; box-shadow: 0 0 0 3px var(--ink); }
  .plans { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 1.25rem; margin-top: 1.75rem; max-width: 62rem; }
  .steps { background: var(--pale); }
  ol { display: grid; grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); gap: 2rem; margin: 1.75rem 0 0; padding: 0; list-style: none; counter-reset: s; }
  li { counter-increment: s; }
  li::before { content: counter(s); display: block; font-family: var(--font-display); font-weight: 900; font-size: 2.6rem; line-height: 1; color: var(--deep); }
  li strong { display: block; margin: 0.6rem 0 0.25rem; font-size: 1.15rem; }
</style>
