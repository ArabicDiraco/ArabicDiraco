<script lang="ts">
  import { l, t } from '$lib/i18n';
  import { invalidateAll } from '$app/navigation';
  import ActivateSimPhone from '$lib/components/ActivateSimPhone.svelte';
  import EsimDetails from '$lib/components/EsimDetails.svelte';
  import InstallSteps from '$lib/components/InstallSteps.svelte';
  import AccountShell from '$lib/components/AccountShell.svelte';
  import type { PageData } from './$types';

  export let data: PageData;

  let iccid = '';
  let error = '';
  let success = '';
  let loading = false;

  async function switchOn(body: { simId: string } | { iccid: string }) {
    if (loading) return;
    error = '';
    success = '';
    loading = true;
    try {
      const res = await fetch('/api/telebey/sims/activate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body)
      });
      const out = await res.json();
      if (!res.ok) error = $t(out?.error) || $t('We couldn’t switch on this SIM.');
      else {
        success = out.sim.status === 'active' ? $t('Your line is on. Restart your phone if you don’t see a signal.') : $t('We’re switching your line on. Your account shows when it’s active.');
        iccid = '';
        await invalidateAll();
      }
    } catch {
      error = $t('We couldn’t reach Telebey. Check your connection and try again.');
    } finally {
      loading = false;
    }
  }
</script>

<svelte:head>
  <title>{$t('Switch on your SIM | Telebey')}</title>
  <meta name="description" content={$t('Switch on your Telebey SIM card or eSIM in the phone you already own.')} />
</svelte:head>

{#if data.user}
  <AccountShell user={data.user}>
    <section class="panel">
      <h2>{$t('Switch on your SIM')}</h2>
      <div class="msgs">
        {#if error}<div class="alert alert--err" role="alert">{error}</div>{/if}
        {#if success}<div class="alert alert--ok" role="status">{success}</div>{/if}
      </div>
      {#if data.sims.length > 0}
        <div class="rows">
          {#each data.sims as sim (sim.id)}
            <div class="sim">
              <div>
                <strong>{$t(sim.name)}</strong>
                <p class="fine">{#if sim.place}{sim.place}<br />{/if}{#if sim.company}{$t('From {company}', { company: sim.company })}<br />{/if}{$t('SIM number')} <bdi>{sim.iccid}</bdi></p>
                {#if sim.waiting}
                  <p><span class="status">{$t('Switching on')}</span></p>
                {:else}
                  <p>{sim.place ? $t('Put the SIM in your router, then switch it on.') : sim.code ? $t('Scan the code with your phone’s camera to add the eSIM, then switch it on.') : $t('Put the SIM in your phone, then switch it on.')}</p>
                  <button type="button" class="btn btn--small" disabled={loading} on:click={() => switchOn({ simId: sim.id })}>{$t('Switch on')}</button>
                {/if}
              </div>
              {#if sim.qr}
                <EsimDetails code={sim.code} qr={sim.qr} />
              {/if}
            </div>
          {/each}
        </div>
      {:else}
        <p class="muted">{$t('No SIMs are waiting on your account. When an order is paid, its SIM shows here.')}</p>
      {/if}
    </section>
    <section class="panel">
      <h2>{$t('Have a SIM card in your hand?')}</h2>
      <form class="stack" on:submit|preventDefault={() => switchOn({ iccid })}>
        <label class="field">{$t('SIM number')} <small>{$t('Printed on the card, starts with 89')}</small>
          <input class="input" type="text" inputmode="numeric" autocomplete="off" dir="ltr" required bind:value={iccid} />
        </label>
        <button type="submit" class="btn" disabled={loading}>{loading ? $t('One moment…') : $t('Switch on')}</button>
      </form>
    </section>
    <InstallSteps />
  </AccountShell>
{:else}
  <section class="page-head activate-hero">
    <div class="activate-bg" aria-hidden="true">
      <img src="/activate-blue-bg.jpg" alt="" class="activate-bg-img" decoding="async" />
      <span class="activate-pulse activate-pulse--1"></span>
      <span class="activate-pulse activate-pulse--2"></span>
      <span class="activate-pulse activate-pulse--3"></span>
      <div class="activate-bg-bottom"></div>
    </div>
    <div class="tb-container head-split activate-hero-inner">
      <div class="activate-copy">
        <h1>{$t('Switch on your SIM')}</h1>
        <p>{$t('Keep your phone. Sign in, find your SIM and switch it on.')}</p>
        <div class="btn-row">
          <a class="btn btn--ink" href={$l('/login?next=/activate')}>{$t('Sign in to switch on')}</a>
          <a class="btn btn--white" href={$l('/plans')}>{$t('I need a plan first')}</a>
        </div>
      </div>
      <ActivateSimPhone />
    </div>
  </section>
  <section class="section">
    <div class="tb-container have">
      <h2>{$t('Have these ready')}</h2>
      <dl>
        <div><dt>{$t('Your SIM')}</dt><dd>{$t('The card we sent you, or the eSIM code in your account.')}</dd></div>
        <div><dt>{$t('An unlocked phone')}</dt><dd>{$t('One that isn’t tied to another network. For an eSIM, it has to support eSIM too.')}</dd></div>
      </dl>
    </div>
  </section>
  <div class="tb-container install"><InstallSteps /></div>
{/if}

<style>
  .activate-hero {
    position: relative;
    overflow: hidden;
    background: #e6f2ff;
    padding-bottom: 0;
  }
  .activate-bg {
    position: absolute;
    inset: 0;
    z-index: 0;
    overflow: hidden;
    pointer-events: none;
  }
  .activate-bg-img {
    position: absolute;
    inset: -4%;
    width: 108%;
    height: 108%;
    max-width: none;
    max-height: none;
    object-fit: cover;
    object-position: center;
    display: block;
    margin: 0;
    animation: activateBgFlow 16s ease-in-out infinite;
    will-change: transform;
  }
  :global([dir='rtl']) .activate-bg-img {
    animation: activateBgFlowRtl 16s ease-in-out infinite;
  }
  .activate-pulse {
    position: absolute;
    inset-inline-end: 10%;
    top: 46%;
    width: 14rem;
    height: 14rem;
    border-radius: 50%;
    border: 1.5px solid rgba(255, 255, 255, 0.55);
    transform: translate(0, -50%) scale(0.7);
    opacity: 0;
    animation: activateRing 4.8s cubic-bezier(0.22, 1, 0.36, 1) infinite;
  }
  .activate-pulse--2 { animation-delay: 1.6s; }
  .activate-pulse--3 { animation-delay: 3.2s; }
  .activate-bg-bottom {
    position: absolute;
    inset-inline: 0;
    bottom: 0;
    height: 18%;
    background: linear-gradient(180deg, rgba(255, 255, 255, 0) 0%, rgba(255, 255, 255, 0.65) 75%, #ffffff 100%);
  }
  .activate-hero-inner {
    position: relative;
    z-index: 2;
    align-items: end;
  }
  .activate-copy {
    padding-block: 0.75rem clamp(2.5rem, 5vw, 4rem);
  }
  @keyframes activateBgFlow {
    0%, 100% { transform: scale(1) translate3d(0, 0, 0); }
    50% { transform: scale(1.055) translate3d(-14px, -8px, 0); }
  }
  @keyframes activateBgFlowRtl {
    0%, 100% { transform: scaleX(-1) scale(1) translate3d(0, 0, 0); }
    50% { transform: scaleX(-1) scale(1.055) translate3d(-14px, -8px, 0); }
  }
  @keyframes activateRing {
    0% { transform: translate(0, -50%) scale(0.65); opacity: 0; }
    25% { opacity: 0.65; }
    100% { transform: translate(0, -50%) scale(2.5); opacity: 0; }
  }
  @media (max-width: 760px) {
    .activate-hero-inner {
      grid-template-columns: 1fr;
    }
    .activate-copy {
      padding-block: 0.5rem 1.5rem;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    .activate-copy p {
      margin-inline: auto;
    }
    .activate-copy .btn-row {
      justify-content: center;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .activate-bg-img,
    .activate-pulse {
      animation: none !important;
    }
  }
  .msgs:not(:empty) { margin: 1rem 0 0; }
  .rows { margin-top: 0.5rem; }
  .install { padding-bottom: 4rem; }
  .sim strong { font-size: 1.15rem; color: var(--ink); }
  .sim p { margin: 0.3rem 0 0.8rem; }
  .muted { margin-top: 0.6rem; }
  .stack { max-width: 30rem; margin-top: 1.25rem; }
  .have { display: grid; grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr); gap: 2rem; }
  dl { margin: 0; }
  dl div { padding: 1.1rem 0; border-bottom: 1.5px solid var(--line); }
  dl div:first-child { padding-top: 0; }
  dt { font-family: var(--font-display); font-weight: 700; font-size: 1.25rem; color: var(--ink); }
  dd { margin: 0.2rem 0 0; }
  @media (max-width: 760px) { .have { grid-template-columns: 1fr; } }
</style>
