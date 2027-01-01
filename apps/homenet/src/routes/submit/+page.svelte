<script lang="ts">
  import ListingForm from '$lib/components/ListingForm.svelte';
  import Seo from '$lib/components/Seo.svelte';
  import { href, t } from '$lib/i18n/stores';
  export let data;
  export let form;
</script>

<Seo title={$t('List a Property | HomeNet (homenet.ae)')} description={$t('Sell or rent out your own home, or list homes as an agent. HomeNet checks every home before it goes online.')} />

<div class="hn-container hn-submit-page">
  <a class="hn-back" href={$href('/')}>{$t('← Back to HomeNet')}</a>
  <p class="ad-kicker">{$t('HomeNet Listings · homenet.ae')}</p>
  <h1>{$t('Sell or rent out your home')}</h1>

  {#if !data.profile}
    <div class="ad-card hn-login-gate">
      <h2>{$t('Sign in required')}</h2>
      <p>{$t('Sign in to place a listing. You can sell or rent out your own home, or list homes as an agent.')}</p>
      <div class="hn-gate-actions">
        <a class="ad-btn" href={$href('/login?next=/submit')}>{$t('Sign in to continue')}</a>
        <a class="ad-btn ad-btn--outline" href={$href('/agents')}>{$t('Find a verified advisor')}</a>
      </div>
    </div>
  {:else}
    <p class="hn-sub">
      {$t('HomeNet checks every home before it goes online. It then appears with your name, {name}.', { name: data.profile.displayName })}
      <a href={$href('/account/profile')}>{$t('Change profile')}</a>
    </p>
    <ListingForm action="?/create" agents={data.agents} isAgent={data.profile.kind === 'agent'} error={form?.error} />
  {/if}
</div>

<style>
  .hn-submit-page {
    padding-top: 2rem;
    padding-bottom: 3rem;
    max-width: 820px;
  }

  .hn-back {
    display: inline-block;
    font-size: 0.88rem;
    color: var(--ad-muted);
    margin-bottom: 1rem;
  }

  .hn-submit-page h1 {
    margin-top: 0.35rem;
    font-size: clamp(1.8rem, 3.2vw, 2.35rem);
  }

  .hn-sub {
    margin: 0.55rem 0 1.5rem;
    color: var(--ad-muted);
  }

  .hn-sub a {
    color: var(--hn-action);
    font-weight: 600;
  }

  .hn-login-gate {
    margin-top: 1.5rem;
    padding: 2rem;
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
  }

  .hn-login-gate h2 {
    font-size: 1.35rem;
  }

  .hn-login-gate p {
    margin: 0;
    color: var(--ad-muted);
    line-height: 1.6;
    max-width: 56ch;
  }

  .hn-gate-actions {
    margin-top: 0.5rem;
    display: flex;
    gap: 0.75rem;
    flex-wrap: wrap;
  }
</style>
