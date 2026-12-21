<script lang="ts">
  import { page } from '$app/stores';
  import { enhance } from '$app/forms';
  import type { ActionData, PageData } from './$types';
  import { COUNTRIES, MONEY } from '$lib/bank';
  import SandboxNote from '$lib/components/bank/SandboxNote.svelte';
  import BankGate from '$lib/components/bank/BankGate.svelte';
  import BusinessHome from '$lib/components/bank/BusinessHome.svelte';
  import PersonalOverview from '$lib/components/bank/PersonalOverview.svelte';

  /**
   * Overview of the Diraco Pay banking app: balances of the payer's accounts and crypto wallets, the card, quick actions
   * (send, receive, exchange, card, pay an invoice) and the latest activity. Before there is an account: the form to open one.
   */
  export let data: PageData;
  export let form: ActionData;

  $: user = $page.data.user;
  $: firstName = (user?.displayName ?? '').split(' ')[0] || 'there';
  $: business = data.membership?.type === 'business';
  $: overview = data.overview;
  $: active = overview?.customer.status === 'active';
  $: card = data.cards.find((c) => c.status === 'active') ?? data.cards.find((c) => c.status !== 'cancelled');

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  const countries = COUNTRIES;
  let v: Record<string, string>;
  $: v = (form as { values?: Record<string, string> } | null)?.values ?? { legalName: user?.displayName ?? '', countryCode: 'AE', currency: 'AED' };
  $: fields = ((form as { fields?: Record<string, string> } | null)?.fields ?? {}) as Record<string, string>;
  let busy = false;
</script>

<svelte:head>
  <title>Overview — Diraco Pay</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<div class="bk-page">
  <header class="bk-head rise">
    <div>
      <p class="date">{today}</p>
      <h1>{business && active ? overview?.customer.displayName : `${greeting}, ${firstName}`}</h1>
    </div>
    {#if active && business}
      <div class="bk-actions">
        <a href="/dashboard/sales" class="btn btn--secondary">Sales</a>
        <a href="/dashboard/get-paid?new=link" class="btn">Get paid</a>
      </div>
    {/if}
  </header>

  {#if active && overview && business}
    <BusinessHome {overview} sales={data.sales} approvals={data.approvals} role={data.membership?.role ?? 'viewer'}
      message={form && 'decided' in form ? String(form.decided) : form && 'message' in form && form.message ? String(form.message) : null} />
  {:else if active && overview && overview.accounts.length}
    <PersonalOverview {overview} accountId={data.accountId} activity={data.activity} statement={data.statement} pending={data.pending} {card} />
  {:else if data.bankConfigured && !data.bankError && !data.membership}
    <section class="bk-grid2 rise" style="--d: 60ms">
      <div class="bk-panel">
        <h2>Open your Diraco account</h2>
        {#if form && 'message' in form && form.message}<p class="alert alert--error">{form.message}</p>{/if}
        <form method="POST" action="?/open" use:enhance={() => { busy = true; return async ({ update }) => { busy = false; await update(); }; }}>
          <div class="field">
            <label for="legalName">Full legal name</label>
            <input id="legalName" name="legalName" class="input" class:is-invalid={fields.legalName} required minlength="2" maxlength="200" value={v.legalName ?? ''} autocomplete="name" />
            {#if fields.legalName}<span class="error">{fields.legalName}</span>{:else}<span class="hint">As on your passport or ID.</span>{/if}
          </div>
          <div class="bk-row2">
            <div class="field">
              <label for="dateOfBirth">Date of birth</label>
              <input id="dateOfBirth" name="dateOfBirth" type="date" class="input" class:is-invalid={fields.dateOfBirth} required value={v.dateOfBirth ?? ''} autocomplete="bday" />
              {#if fields.dateOfBirth}<span class="error">{fields.dateOfBirth}</span>{/if}
            </div>
            <div class="field">
              <label for="countryCode">Country of residence</label>
              <select id="countryCode" name="countryCode" class="input" value={v.countryCode ?? 'AE'}>
                {#each countries as [code, name]}<option value={code}>{name}</option>{/each}
              </select>
            </div>
          </div>
          <div class="field">
            <span class="label" id="cur-label">Main currency</span>
            <div class="chips" role="radiogroup" aria-labelledby="cur-label">
              {#each MONEY as c}
                <label class="chip"><input type="radio" name="currency" value={c} checked={(v.currency ?? 'AED') === c} /><span>{c}</span></label>
              {/each}
            </div>
            <span class="hint">You can add other currencies and crypto wallets later.</span>
          </div>
          <div class="field">
            <label for="phone">Mobile number <span class="opt">(optional)</span></label>
            <input id="phone" name="phone" class="input" maxlength="20" value={v.phone ?? ''} autocomplete="tel" inputmode="tel" />
            {#if fields.phone}<span class="error">{fields.phone}</span>{/if}
          </div>
          <button class="btn btn--block" disabled={busy}>{busy ? 'Opening…' : 'Open my account'}</button>
        </form>
      </div>
      <div class="bk-panel bk-panel--band why">
        <h2>One account for money and crypto</h2>
        <ul class="checks">
          <li>Accounts in AED, EUR, USD and GBP</li>
          <li>A Diraco Pay card for online and in-store payments</li>
          <li>Wallets for USDC, Bitcoin and Ether: receive and send</li>
          <li>Exchange between money and crypto in seconds</li>
          <li>Pay DIRACO invoices from your balance</li>
        </ul>
        <SandboxNote>Accounts are opened in the sandbox: details are checked by our team, and all money is simulated.</SandboxNote>
      </div>
    </section>
  {:else}
    <BankGate />
  {/if}
</div>

<style>
  .rise { animation: rise 0.6s cubic-bezier(0.2, 0.7, 0.2, 1) both; animation-delay: var(--d, 0ms); }
  @keyframes rise { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .rise { animation: none; } }

  .date { margin: 0 0 0.375rem; font-size: 0.875rem; color: var(--ad-muted); }

  .why { display: grid; gap: 1rem; }
  .why h2 { margin: 0; }
  .opt { font-weight: 400; color: var(--ad-muted); }
  .label { font-size: 0.875rem; font-weight: 600; color: var(--ad-ink); }
</style>
