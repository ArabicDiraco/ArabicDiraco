<script lang="ts">
  import { comma, l, t } from '$lib/i18n';
  import AccountShell from '$lib/components/AccountShell.svelte';
  import LineUsage from '$lib/components/LineUsage.svelte';
  import UsageHistory from '$lib/components/UsageHistory.svelte';
  import { gb } from '$lib/usage';
  import { LINE_STATUS, ORDER_STATUS } from '$lib/orderStatus';
  import type { PageData } from './$types';

  export let data: PageData;

  $: activeSims = data.sims.filter((s) => s.status === 'active');
  let shownLine = '';
  $: primarySim = activeSims.find((s) => s.id === shownLine) ?? activeSims.find((s) => s.usageAt) ?? activeSims[0] ?? null;
  $: label = (s: PageData['sims'][number]) => s.nickname || s.place || (s.msisdn ? `+${s.msisdn}` : s.planName ? $t(s.planName) : $t('Telebey 5G'));
  $: toSwitchOn = data.sims.some((s) => s.status === 'assigned');
  $: orderWaiting = data.orders.some((o) => o.status === 'processing' || o.status === 'paid');
  $: totalUsedMb = data.sims.reduce((sum, s) => sum + s.dataUsedMb, 0);
  $: latestOrder = data.orders[0] ?? null;

  let aiPrompt = '';
  let aiBusy = false;
  let aiAnswer = '';
  let aiNeedsConfirm = false;
  let aiError = '';

  async function askTelebeyAi() {
    if (!aiPrompt.trim() || aiBusy) return;
    aiBusy = true;
    aiError = '';
    aiAnswer = '';
    aiNeedsConfirm = false;
    try {
      const res = await fetch('/api/v1/customer/ai-assistant', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: aiPrompt.trim(), marketCode: data.superApp?.locale.marketCode || 'SA' })
      });
      const json = await res.json();
      if (!res.ok) {
        aiError = json?.error?.message || 'Unable to reach assistant.';
      } else {
        aiAnswer = json?.data?.reply || '';
        aiNeedsConfirm = Boolean(json?.data?.requiresExplicitConfirmation);
      }
    } catch {
      aiError = 'Connection interrupted. Please try again.';
    } finally {
      aiBusy = false;
    }
  }
</script>

<svelte:head>
  <title>{$t('My account | Telebey')}</title>
  <meta name="robots" content="noindex" />
</svelte:head>

{#if data.user}
<AccountShell user={data.user} phone={data.profile?.phone ?? ''}>
  {#if data.user.confirm}
    <p class="panel ask">{$t('Did somebody give you a SIM? Confirm your email address first, then you see it here.')} <a href={$l('/profile#email')}>{$t('Confirm my address')}</a></p>
  {/if}
  {#if primarySim}
    <section class="usage sim-shape">
      <div class="top">
        <h2>{primarySim.planName ? $t(primarySim.planName) : $t('Telebey 5G')}</h2>
        {#if activeSims.length > 1}
          <select class="input" aria-label={$t('Line')} value={primarySim.id} on:change={(e) => (shownLine = e.currentTarget.value)}>
            {#each activeSims as s (s.id)}<option value={s.id}>{label(s)}</option>{/each}
          </select>
        {:else}<strong><bdi>{label(primarySim)}</bdi></strong>{/if}
      </div>
      <LineUsage sim={primarySim} big />
      <div class="btn-row"><a href={$l('/manage-data')} class="btn btn--ink btn--small">{primarySim.payer && !primarySim.payer.mine ? $t('Ask for more data') : primarySim.place ? $t('Renew') : $t('Renew or top up')}</a></div>
      {#if data.sims.length > 1}<p>{$t('{totalUsedMb} GB across all {n} lines', { totalUsedMb: gb(totalUsedMb), n: data.sims.length })}</p>{/if}
    </section>
  {:else}
    <section class="panel message">
      <img src="/stickers/yalla.svg" alt="" />
      <h2>{toSwitchOn ? $t('Your SIM is ready to switch on') : data.sims.length > 0 ? $t('Your line isn’t on yet') : orderWaiting ? $t('Your order is in') : $t('Let’s get you connected')}</h2>
      <p>{toSwitchOn ? $t('Put it in your phone, then switch it on here.') : data.sims.length > 0 ? $t('You can see where it is under Your lines.') : orderWaiting ? $t('Your SIM shows here once the order is paid.') : $t('Choose a plan and we’ll get you a SIM.')}</p>
      <div class="btn-row">
        {#if toSwitchOn}<a href={$l('/activate')} class="btn">{$t('Switch on your SIM')}</a>
        {:else if orderWaiting}<a href={$l('/order-history')} class="btn">{$t('See my orders')}</a>
        {:else if data.sims.length === 0}<a href={$l('/plans')} class="btn">{$t('See plans')}</a>{/if}
      </div>
    </section>
  {/if}

  {#if data.sims.length > 0}
    <section class="panel">
      <div class="panel-head"><h2>{$t('Your lines')}</h2><a href={$l('/manage-data')} class="btn btn--soft btn--small">{$t('Manage lines')}</a></div>
      <div class="rows">
        {#each data.sims as sim (sim.id)}
          <div>
            <div class="row">
              <strong><bdi>{label(sim)}</bdi></strong>
              <span class="status" class:status--ok={sim.status === 'active'} class:status--bad={sim.status === 'blocked'}>{$t(LINE_STATUS[sim.status])}</span>
            </div>
            <p class="fine">{$t('SIM number')} <bdi>{sim.iccid}</bdi></p>
          </div>
        {/each}
      </div>
    </section>
  {/if}

  {#if data.history.length > 0}
    <section class="panel">
      <div class="panel-head"><h2>{$t('Data use')}</h2></div>
      <UsageHistory items={data.history} lines={data.sims.map((s) => ({ id: s.id, label: label(s) }))} everyMinutes={data.everyMinutes} />
    </section>
  {/if}

  {#if latestOrder}
    <section class="panel">
      <div class="panel-head"><h2>{$t('Latest order')}</h2><a href={$l('/order-history')} class="link">{$t('All orders')}</a></div>
      <div class="row">
        <span>{latestOrder.items.map((i) => $t(i.productName)).join($comma)}</span>
        <strong>${(latestOrder.totalCents / 100).toFixed(2)}</strong>
      </div>
      <p class="fine"><bdi>{latestOrder.id}</bdi>{$comma}{$t(ORDER_STATUS[latestOrder.status])}</p>
    </section>
  {/if}

  {#if data.superApp}
    <section class="panel">
      <div class="panel-head">
        <h2>{$t('Unified Telebey Account')}</h2>
        <a href={$l('/profile')} class="link">{$t('Security & devices')}</a>
      </div>
      <div class="rows">
        <div class="row">
          <span>{$t('Active sessions & mobile devices')}</span>
          <strong>{data.superApp.unifiedIdentity.activeWebSessions} web · {data.superApp.unifiedIdentity.registeredMobileDevices} mobile</strong>
        </div>
        <div class="row">
          <span>{$t('Support tickets & invoices')}</span>
          <strong>{data.superApp.support.tickets.length} tickets · {data.superApp.paymentsAndBilling.invoices.length} invoices</strong>
        </div>
        <div class="row">
          <span>{$t('Loyalty tier & referral code')}</span>
          <strong>{data.superApp.loyalty.tier} · <bdi>{data.superApp.loyalty.referralCode}</bdi></strong>
        </div>
      </div>
      <p class="fine">{data.superApp.loyalty.regulatoryNotice}</p>
    </section>
  {/if}

  {#if data.esimJourney}
    <section class="panel">
      <div class="panel-head">
        <h2>{$t('eSIM journey')}</h2>
        <a href={$l('/activate')} class="link">{$t('Install & activate')}</a>
      </div>
      <div class="rows">
        {#each data.esimJourney.workflow.slice(0, 5) as step (step.key)}
          <div class="row">
            <span>{step.step}. {step.label}</span>
            <span class="status" class:status--ok={step.status === 'completed'}>{step.status}</span>
          </div>
        {/each}
      </div>
      {#if !data.esimJourney.spnGovernance.verified}
        <p class="fine">Custom SPN TELEBEY is pending real Dubai testing on du and Etisalat across iPhone and Android.</p>
      {/if}
    </section>
  {/if}

  <section class="panel">
    <div class="panel-head">
      <h2>{$t('Telebey AI Assistant')}</h2>
      <a href={$l('/help')} class="link">{$t('Human support')}</a>
    </div>
    <form class="ai-row" on:submit|preventDefault={askTelebeyAi}>
      <input
        class="input"
        type="text"
        bind:value={aiPrompt}
        placeholder="Ask about your eSIM setup, confirmed data usage, roaming, or bills…"
        aria-label="Ask Telebey AI Assistant"
      />
      <button type="submit" class="btn btn--small" disabled={aiBusy}>{aiBusy ? 'Checking…' : 'Ask'}</button>
    </form>
    {#if aiError}<p class="fine">{aiError}</p>{/if}
    {#if aiAnswer}
      <p class="ai-reply">{aiAnswer}</p>
      {#if aiNeedsConfirm}
        <p class="fine">Confirmation required: no purchase, cancellation, or refund was executed automatically.</p>
      {/if}
    {/if}
  </section>
</AccountShell>
{/if}

<style>
  .ask a { color: var(--deep); font-weight: 700; text-decoration: underline; text-underline-offset: 3px; }
  .usage { padding: 1.75rem; background: var(--yellow); color: var(--ink); }
  .usage h2 { font-size: 1.3rem; }
  .usage > p { margin-top: 1rem; font-weight: 600; }
  .usage .btn-row { margin-top: 1.25rem; }
  .top { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.5rem 1rem; margin-bottom: 0.8rem; padding-inline-end: 1.5rem; }
  .top .input { width: auto; max-width: 100%; min-height: 2.6rem; padding-block: 0.3rem; }
  .ai-row { display: flex; gap: 0.6rem; align-items: center; margin-top: 0.5rem; }
  .ai-row .input { flex: 1; min-width: 0; }
  .ai-reply { margin-top: 0.75rem; line-height: 1.5; }
</style>
