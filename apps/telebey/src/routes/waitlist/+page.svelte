<script lang="ts">
  import { enhance } from '$app/forms';
  import { l, lang, t } from '$lib/i18n';
  import { regionList, regionName } from '$lib/region';
  import type { ActionData, PageData } from './$types';

  export let data: PageData;
  export let form: ActionData;

  let sending = false;
  $: country = regionName(data.market.country, $lang);
  $: countries = regionList(data.market.sells, $lang);
</script>

<svelte:head>
  <title>{$t('Waiting list | Telebey')}</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<section class="page-head page-head--yellow">
  <div class="tb-container head-split">
    <div>
      {#if data.market.open}
        <h1>{$t('Telebey is open in {country}', { country })}</h1>
        <p>{$t('Pick your data and order online.')}</p>
        <div class="btn-row"><a class="btn btn--ink" href={$l('/plans')}>{$t('See plans')}</a></div>
      {:else if form?.joined}
        <h1>{$t('You’re on the list')}</h1>
        <p role="status">{$t('We’ll write to {email} when Telebey opens in {country}.', { email: form.email, country })}</p>
        <div class="btn-row"><a class="btn btn--ink" href={$l('/plans')}>{$t('See plans')}</a></div>
      {:else}
        <h1>{$t('Telebey isn’t open in {country} yet', { country })}</h1>
        <p>{$t('Look around as much as you like. You can order and switch on a SIM from {countries} for now.', { countries })}</p>
        <form method="POST" use:enhance={() => { sending = true; return async ({ update }) => { await update(); sending = false; }; }}>
          <label class="field">{$t('Email')}
            <input class="input" type="email" name="email" required autocomplete="email" value={form?.email ?? data.user?.email ?? ''} />
          </label>
          <button type="submit" class="btn btn--ink" disabled={sending}>{sending ? $t('Sending…') : $t('Tell me when you open')}</button>
        </form>
        {#if form?.error}<p class="alert alert--err" role="alert">{$t(form.error)}</p>{/if}
        <p class="fine">{$t('You get one email when we open in {country}. Then we delete your address.', { country })}</p>
      {/if}
    </div>
    <img src="/stickers/{data.market.open ? 'yalla' : form?.joined ? 'love' : 'typing'}.svg" alt="" width="270" height="270" />
  </div>
</section>

<style>
  form { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 0.75rem; margin-top: 1.75rem; }
  form .field { flex: 1 1 16rem; max-width: 24rem; }
  .fine { margin-top: 1rem; font-size: 1rem; }
  .alert { margin-top: 1rem; }
</style>
