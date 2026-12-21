<script lang="ts">
  import { enhance } from '$app/forms';
  import { page } from '$app/stores';
  import type { PageData } from './$types';
  import { amountText, ASSET_NAMES, isCrypto, NETWORKS, NETWORK_NAMES, shortAddress, type BankAccount, type BankQuote, type BankTransfer } from '$lib/bank';
  import Coin from '$lib/components/bank/Coin.svelte';
  import SandboxNote from '$lib/components/bank/SandboxNote.svelte';
  import BankGate from '$lib/components/bank/BankGate.svelte';

  /** Send money: to a Diraco account, to a bank (IBAN), crypto to a wallet address, or exchange between own accounts. */
  export let data: PageData;
  export let form: {
    tab?: string; message?: string; fields?: Record<string, string>; values?: Record<string, string>;
    transfer?: BankTransfer; quote?: BankQuote; saved?: string; savedId?: string;
  } | null;

  const TABS = [
    { id: 'diraco', label: 'Diraco account' },
    { id: 'bank', label: 'Bank' },
    { id: 'crypto', label: 'Crypto' },
    { id: 'exchange', label: 'Exchange' }
  ] as const;

  $: overview = data.overview;
  $: active = overview?.customer.status === 'active';
  $: accounts = (overview?.accounts ?? []).filter((a) => a.status === 'active') as BankAccount[];
  $: money = accounts.filter((a) => !isCrypto(a.currency));
  $: wallets = accounts.filter((a) => isCrypto(a.currency));
  $: bankBeneficiaries = data.beneficiaries.filter((b) => b.type === 'external');

  let tab: string = $page.url.searchParams.get('tab') ?? 'diraco';
  $: if (form?.tab) tab = form.tab;
  $: if (!TABS.some((t) => t.id === tab)) tab = 'diraco';

  const qFrom = $page.url.searchParams.get('from') ?? '';
  const qTo = $page.url.searchParams.get('to') ?? '';
  const pick = (list: BankAccount[], id: string) => (list.some((a) => a.id === id) ? id : list[0]?.id ?? '');

  // A fresh idempotency key per attempt: a double click or a retry gives one transfer, not two.
  const newKey = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Date.now()) + Math.random());
  let key = newKey();

  // The account to pay from: kept while it fits the tab (money for Diraco/bank, a wallet for crypto), else the first that does.
  function fitFrom(t: string, list: BankAccount[], current: string) {
    const fits = t === 'crypto' ? list.filter((a) => isCrypto(a.currency)) : t === 'exchange' ? list : list.filter((a) => !isCrypto(a.currency));
    return pick(fits, fits.some((a) => a.id === current) ? current : qFrom);
  }
  let from = '';
  $: from = fitFrom(tab, accounts, from);
  // while a price is shown, the side panel shows the account the exchange pays from
  $: if (form?.quote && form.values?.from) from = form.values.from;
  $: fromAccount = accounts.find((a) => a.id === from);

  let to = '';
  $: if (tab === 'exchange' && (!to || to === from || !accounts.some((a) => a.id === to)))
    to = accounts.find((a) => a.id === qTo && a.id !== from)?.id ?? accounts.find((a) => a.id !== from && a.currency !== fromAccount?.currency)?.id ?? '';
  $: toAccount = accounts.find((a) => a.id === to);

  let network = '';
  $: nets = fromAccount ? NETWORKS[fromAccount.currency] ?? [] : [];
  $: if (!nets.includes(network)) network = nets[0] ?? '';

  $: v = form?.values ?? {};
  $: fe = form?.fields ?? {};
  $: quote = form?.quote && form.tab === 'exchange' ? form.quote : null;
  $: done = form?.transfer ?? null;
  let addBank = false;
  $: if (form?.saved) addBank = false;
  let busy = false;

  function submit() {
    busy = true;
    return async ({ result, update }: { result: { type: string }; update: (o?: { reset?: boolean }) => Promise<void> }) => {
      busy = false;
      await update({ reset: result.type === 'success' });
      if (result.type === 'success') key = newKey();
    };
  }

  function again() {
    form = null;
    key = newKey();
  }
</script>

<svelte:head>
  <title>Send — Diraco Pay</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<div class="bk-page">
  <header class="bk-head">
    <div>
      <h1>Send</h1>
      <p>Pay a Diraco account or a bank, send crypto to a wallet, or exchange between your own accounts.</p>
    </div>
  </header>

  {#if active && overview}
    {#if done}
      <section class="bk-panel result" aria-live="polite">
        <span class="tick" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
        </span>
        <h2>{done.status === 'completed' ? (done.type === 'fx' ? 'Exchanged' : 'Sent') : 'Payment submitted'}</h2>
        <p class="big">{amountText(done.amount, done.currency)} {done.currency}{#if done.type === 'fx'} → {amountText(done.creditAmount, done.creditCurrency)} {done.creditCurrency}{/if}</p>
        <dl class="bk-kv">
          <dt>Status</dt><dd><span class="bk-status {done.status}">{done.status.replace(/_/g, ' ')}</span></dd>
          {#if done.statusReason}<dt>Note</dt><dd>{done.statusReason}</dd>{/if}
          <dt>From</dt><dd>{done.fromAccountNumber}</dd>
          {#if done.cryptoAddress}
            <dt>To</dt><dd><code>{done.cryptoAddress}</code></dd>
            <dt>Network</dt><dd>{NETWORK_NAMES[done.cryptoNetwork ?? ''] ?? done.cryptoNetwork}</dd>
          {:else if done.beneficiaryName}
            <dt>To</dt><dd>{done.beneficiaryName}</dd>
          {:else if done.toAccountNumber}
            <dt>To</dt><dd>{done.toAccountNumber}</dd>
          {/if}
          {#if done.fxRate}<dt>Rate</dt><dd>1 {done.currency} = {done.fxRate} {done.creditCurrency}</dd>{/if}
          {#if Number(done.fee) > 0}<dt>{done.type === 'crypto' ? 'Network fee' : 'Fee'}</dt><dd>{amountText(done.fee, done.currency)} {done.currency}</dd>{/if}
          <dt>Reference</dt><dd>{done.reference}</dd>
          {#if done.providerReference}<dt>{done.type === 'crypto' ? 'Transaction' : 'Rail reference'}</dt><dd><code>{shortAddress(done.providerReference)}</code></dd>{/if}
        </dl>
        <div class="row">
          <button type="button" class="btn" on:click={again}>Make another</button>
          <a class="btn btn--secondary" href="/dashboard/activity">See activity</a>
        </div>
      </section>
    {:else}
      <div class="bk-seg tabs" role="tablist" aria-label="Send to">
        {#each TABS as t}
          <button type="button" role="tab" class:on={tab === t.id} aria-selected={tab === t.id} on:click={() => { tab = t.id; form = null; }}>{t.label}</button>
        {/each}
      </div>

      <section class="bk-grid2">
        <div class="bk-panel">
          {#if form?.message && !form.saved}<p class="alert alert--error" role="alert">{form.message}</p>{/if}

          {#if tab === 'diraco'}
            {#if money.length}
              <form method="POST" action="?/diraco" use:enhance={submit} class="stack">
                <input type="hidden" name="key" value={key} />
                <div class="field">
                  <label for="from">From</label>
                  <select id="from" name="from" class="input" bind:value={from}>
                    {#each money as a}<option value={a.id}>{a.name} · {amountText(a.balance.available, a.currency)} {a.currency}</option>{/each}
                  </select>
                </div>
                <div class="field">
                  <label for="to">To account number</label>
                  <input id="to" name="to" class="input" required autocomplete="off" spellcheck="false" placeholder="ADC0000000000000" value={v.to ?? ''} aria-invalid={!!fe.toAccountNumber} />
                  {#if fe.toAccountNumber}<p class="err">{fe.toAccountNumber}</p>{/if}
                </div>
                <div class="field">
                  <label for="amount">Amount in {fromAccount?.currency ?? ''}</label>
                  <input id="amount" name="amount" class="input" inputmode="decimal" required placeholder="0.00" value={v.amount ?? ''} aria-invalid={!!fe.amount} />
                  {#if fe.amount}<p class="err">{fe.amount}</p>{/if}
                </div>
                <div class="field">
                  <label for="description">Note <span class="opt">(optional)</span></label>
                  <input id="description" name="description" class="input" maxlength="140" value={v.description ?? ''} />
                </div>
                <button class="btn btn--block" disabled={busy}>{busy ? 'Sending…' : 'Send'}</button>
              </form>
            {:else}
              <p class="bk-empty">Open a money account first. <a href="/dashboard/accounts">Open one</a></p>
            {/if}

          {:else if tab === 'bank'}
            {#if form?.saved}<p class="alert alert--success">{form.saved} is saved. You can pay them now.</p>{/if}
            {#if addBank || !bankBeneficiaries.length}
              <h2>{bankBeneficiaries.length ? 'New bank beneficiary' : 'Add who you pay'}</h2>
              <form method="POST" action="?/beneficiary" use:enhance={submit} class="stack">
                <div class="field">
                  <label for="bname">Name of the account holder</label>
                  <input id="bname" name="name" class="input" required maxlength="140" value={v.name ?? ''} aria-invalid={!!fe.name} />
                  {#if fe.name}<p class="err">{fe.name}</p>{/if}
                </div>
                <div class="field">
                  <label for="iban">IBAN</label>
                  <input id="iban" name="iban" class="input" required autocomplete="off" spellcheck="false" placeholder="AE07 0331 2345 6789 0123 456" value={v.iban ?? ''} aria-invalid={!!fe.iban} />
                  {#if fe.iban}<p class="err">{fe.iban}</p>{/if}
                </div>
                <div class="bk-row2">
                  <div class="field">
                    <label for="bic">BIC <span class="opt">(optional)</span></label>
                    <input id="bic" name="bic" class="input" autocomplete="off" spellcheck="false" value={v.bic ?? ''} aria-invalid={!!fe.bic} />
                    {#if fe.bic}<p class="err">{fe.bic}</p>{/if}
                  </div>
                  <div class="field">
                    <label for="bcur">Currency</label>
                    <select id="bcur" name="currency" class="input">
                      {#each money.map((a) => a.currency).filter((c, i, l) => l.indexOf(c) === i) as c}<option value={c} selected={v.currency === c}>{c}</option>{/each}
                    </select>
                  </div>
                </div>
                <div class="field">
                  <label for="bankName">Bank <span class="opt">(optional)</span></label>
                  <input id="bankName" name="bankName" class="input" maxlength="140" value={v.bankName ?? ''} />
                </div>
                <div class="row">
                  <button class="btn" disabled={busy}>{busy ? 'Saving…' : 'Save beneficiary'}</button>
                  {#if bankBeneficiaries.length}<button type="button" class="btn btn--secondary" on:click={() => (addBank = false)}>Cancel</button>{/if}
                </div>
              </form>
            {:else}
              <form method="POST" action="?/bank" use:enhance={submit} class="stack">
                <input type="hidden" name="key" value={key} />
                <div class="field">
                  <label for="beneficiary">To</label>
                  <select id="beneficiary" name="beneficiary" class="input">
                    {#each bankBeneficiaries as b}<option value={b.id} selected={b.id === (form?.savedId ?? v.beneficiary)}>{b.name} · {b.iban ? shortAddress(b.iban) : b.bankName} · {b.currency}</option>{/each}
                  </select>
                  {#if fe.beneficiaryId}<p class="err">{fe.beneficiaryId}</p>{/if}
                  <button type="button" class="link" on:click={() => (addBank = true)}>+ New beneficiary</button>
                </div>
                <div class="field">
                  <label for="bfrom">From</label>
                  <select id="bfrom" name="from" class="input" bind:value={from}>
                    {#each money as a}<option value={a.id}>{a.name} · {amountText(a.balance.available, a.currency)} {a.currency}</option>{/each}
                  </select>
                </div>
                <div class="field">
                  <label for="bamount">Amount in {fromAccount?.currency ?? ''}</label>
                  <input id="bamount" name="amount" class="input" inputmode="decimal" required placeholder="0.00" value={v.amount ?? ''} aria-invalid={!!fe.amount} />
                  {#if fe.amount}<p class="err">{fe.amount}</p>{/if}
                </div>
                <div class="field">
                  <label for="bdesc">Reference <span class="opt">(optional)</span></label>
                  <input id="bdesc" name="description" class="input" maxlength="140" value={v.description ?? ''} />
                </div>
                <button class="btn btn--block" disabled={busy}>{busy ? 'Sending…' : 'Send to bank'}</button>
              </form>
            {/if}

          {:else if tab === 'crypto'}
            {#if wallets.length}
              <form method="POST" action="?/crypto" use:enhance={submit} class="stack">
                <input type="hidden" name="key" value={key} />
                <div class="field">
                  <label for="cfrom">From wallet</label>
                  <select id="cfrom" name="from" class="input" bind:value={from}>
                    {#each wallets as a}<option value={a.id}>{ASSET_NAMES[a.currency]} · {amountText(a.balance.available, a.currency)} {a.currency}</option>{/each}
                  </select>
                </div>
                {#if nets.length > 1}
                  <div class="field">
                    <span class="lbl">Network</span>
                    <div class="bk-seg nets" role="group" aria-label="Network">
                      {#each nets as n}<button type="button" class:on={network === n} aria-pressed={network === n} on:click={() => (network = n)}>{NETWORK_NAMES[n]}</button>{/each}
                    </div>
                  </div>
                {/if}
                <input type="hidden" name="network" value={network} />
                <div class="field">
                  <label for="address">Wallet address on {NETWORK_NAMES[network] ?? ''}</label>
                  <input id="address" name="address" class="input mono" required autocomplete="off" spellcheck="false" placeholder={network === 'bitcoin' ? 'bc1…' : network === 'solana' ? 'Solana address' : '0x…'} value={v.address ?? ''} aria-invalid={!!fe.toAddress} />
                  {#if fe.toAddress}<p class="err">{fe.toAddress}</p>{/if}
                  {#if fe.network}<p class="err">{fe.network}</p>{/if}
                </div>
                <div class="field">
                  <label for="camount">Amount in {fromAccount?.currency ?? ''}</label>
                  <input id="camount" name="amount" class="input" inputmode="decimal" required placeholder="0.00" value={v.amount ?? ''} aria-invalid={!!fe.amount} />
                  {#if fe.amount}<p class="err">{fe.amount}</p>{/if}
                </div>
                <p class="hint">Check the address and network: crypto sent to a wrong address can’t be brought back.</p>
                <button class="btn btn--block" disabled={busy}>{busy ? 'Sending…' : `Send ${fromAccount?.currency ?? ''}`}</button>
              </form>
            {:else}
              <p class="bk-empty">You don’t have a crypto wallet yet. <a href="/dashboard/accounts">Add USDC, BTC or ETH</a></p>
            {/if}

          {:else}
            {#if accounts.length > 1}
              {#if quote}
                <h2>Check the exchange</h2>
                <dl class="bk-kv">
                  <dt>You pay</dt><dd>{amountText(quote.sellAmount, quote.sellCurrency)} {quote.sellCurrency}</dd>
                  <dt>You get</dt><dd>{amountText(quote.buyAmount, quote.buyCurrency)} {quote.buyCurrency}</dd>
                  <dt>Rate</dt><dd>1 {quote.sellCurrency} = {quote.customerRate} {quote.buyCurrency}</dd>
                  <dt>Price holds until</dt><dd>{new Date(quote.expiresAtUtc).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</dd>
                </dl>
                <form method="POST" action="?/exchange" use:enhance={submit} class="row confirm">
                  <input type="hidden" name="key" value={key} />
                  <input type="hidden" name="from" value={v.from} />
                  <input type="hidden" name="to" value={v.to} />
                  <input type="hidden" name="amount" value={quote.sellAmount} />
                  <input type="hidden" name="quote" value={quote.id} />
                  <button class="btn" disabled={busy}>{busy ? 'Exchanging…' : 'Exchange'}</button>
                  <button type="button" class="btn btn--secondary" on:click={() => (form = null)}>Change</button>
                </form>
              {:else}
                <form method="POST" action="?/quote" use:enhance={submit} class="stack">
                  <div class="field">
                    <label for="xfrom">From</label>
                    <select id="xfrom" name="from" class="input" bind:value={from}>
                      {#each accounts as a}<option value={a.id}>{a.name} · {amountText(a.balance.available, a.currency)} {a.currency}</option>{/each}
                    </select>
                  </div>
                  <div class="field">
                    <label for="xto">To</label>
                    <select id="xto" name="to" class="input" bind:value={to}>
                      {#each accounts.filter((a) => a.id !== from && a.currency !== fromAccount?.currency) as a}<option value={a.id}>{a.name} · {a.currency}</option>{/each}
                    </select>
                  </div>
                  <div class="field">
                    <label for="xamount">Amount in {fromAccount?.currency ?? ''}</label>
                    <input id="xamount" name="amount" class="input" inputmode="decimal" required placeholder="0.00" value={v.amount ?? ''} aria-invalid={!!(fe.sellAmount || fe.amount)} />
                    {#if fe.sellAmount || fe.amount}<p class="err">{fe.sellAmount || fe.amount}</p>{/if}
                  </div>
                  <button class="btn btn--block" disabled={busy || !toAccount}>{busy ? 'Getting price…' : 'Get price'}</button>
                </form>
              {/if}
            {:else}
              <p class="bk-empty">Open a second account or wallet to exchange. <a href="/dashboard/accounts">Open one</a></p>
            {/if}
          {/if}
        </div>

        <aside class="bk-panel bk-panel--band side">
          {#if fromAccount}
            <p class="lbl">Available</p>
            <p class="avail"><Coin currency={fromAccount.currency} /> {amountText(fromAccount.balance.available, fromAccount.currency)} {fromAccount.currency}</p>
          {/if}
          {#if tab === 'diraco'}
            <p>Payments between Diraco accounts arrive straight away. Both accounts must be in the same currency; use Exchange first if they aren’t.</p>
          {:else if tab === 'bank'}
            <p>Bank payments go out by IBAN in AED, EUR, USD or GBP. New beneficiaries are screened before the first payment.</p>
          {:else if tab === 'crypto'}
            <p>USDC goes out on Ethereum or Solana, BTC on Bitcoin and ETH on Ethereum. A network fee is added to the amount.</p>
          {:else}
            <p>Exchange between your money accounts and crypto wallets. You see the price before you confirm, and it holds for a short time.</p>
          {/if}
          <SandboxNote />
        </aside>
      </section>
    {/if}
  {:else}
    <BankGate />
  {/if}
</div>

<style>
  .tabs { justify-self: start; max-width: 100%; }
  .stack { display: grid; gap: 0.25rem; }
  .row { display: flex; gap: 0.75rem; flex-wrap: wrap; align-items: center; }
  .confirm { margin-top: 1.25rem; }
  .err { margin: 0.375rem 0 0; font-size: 0.8125rem; color: var(--ad-error); }
  .opt { font-weight: 400; color: var(--ad-muted); }
  .lbl { display: block; margin: 0 0 0.5rem; font-size: 0.875rem; font-weight: 600; }
  .nets { width: max-content; max-width: 100%; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.875rem; }
  .hint { margin: 0 0 1rem; font-size: 0.8125rem; color: var(--ad-muted); }
  .link { justify-self: start; margin-top: 0.5rem; padding: 0; border: 0; background: none; font: inherit; font-size: 0.875rem; font-weight: 600; color: var(--ad-ink); text-decoration: underline; cursor: pointer; }
  .side { display: grid; gap: 0.75rem; align-content: start; }
  .side p { margin: 0; color: var(--ad-muted); font-size: 0.9375rem; }
  .side .lbl { margin: 0; color: var(--ad-ink); }
  .side .avail { display: flex; align-items: center; gap: 0.5rem; color: var(--ad-ink); font-family: var(--ad-heading-font); font-size: 1.5rem; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
  .result { display: grid; gap: 1rem; max-width: 36rem; }
  .result h2 { margin: 0; }
  .result .big { margin: 0; font-family: var(--ad-heading-font); font-size: 1.75rem; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
  .tick { display: grid; place-items: center; width: 2.75rem; height: 2.75rem; border-radius: 50%; background: var(--ad-success-bg); color: #1d5737; }
  .result code { font-size: 0.8125rem; }
</style>
