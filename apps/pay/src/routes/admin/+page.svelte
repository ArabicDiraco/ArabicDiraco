<script lang="ts">
  import { enhance } from '$app/forms';
  import type { ActionData, PageData } from './$types';
  import '$lib/bank.css';
  import { dateTime } from '$lib/bank';
  import { diroMoney, statusLabel } from '$lib/diro';

  /** DIRO operations for staff. Changes ask for a fresh authenticator code; nothing here moves money. */
  export let data: PageData;
  export let form: ActionData;

  const tabs = [
    ['overview', 'Overview'], ['providers', 'Providers'], ['payments', 'Payments'], ['operations', 'Disputes and events'],
    ['keys', 'API usage and audit'], ['ledger', 'Ledger'], ['security', 'Authenticator']
  ];
  const METHODS = ['ideal', 'wero', 'bancontact', 'card', 'applepay', 'googlepay', 'sepa_debit'];
  const short = (d: string | null | undefined) => (d ? dateTime(d).replace(' UTC', '') : '');
  let code = '';
  const confirmed = (t: string) => (e: SubmitEvent) => { if (!confirm(t)) e.preventDefault(); };
  const q = (o: Record<string, string | number>) => '?' + new URLSearchParams(Object.entries({ tab: data.tab, ...o }).map(([k, v]) => [k, String(v)]));
</script>

<svelte:head><title>DIRO operations — Diraco Pay</title><meta name="robots" content="noindex" /></svelte:head>

<div class="container wrap">
  <div class="bk-page">
    <header class="bk-head"><div><h1>DIRO operations</h1><p>Providers, payments, webhooks and the ledger. Staff only.</p></div>
      {#if data.signedIn}<form method="POST" action="?/signout" class="who"><span class="muted small">{data.staff}</span><button class="btn btn--secondary btn--sm">Sign out</button></form>{/if}</header>

    {#if !data.signedIn}
      <section class="bk-panel signin"><h2>Staff sign-in</h2>
        <p class="muted">Use your DIRACO staff account. This is separate from your Diraco Pay sign-in.</p>
        {#if form && 'message' in form && form.message}<p class="alert alert--error" role="alert">{form.message}</p>{/if}
        <form method="POST" action="?/signin" class="stack">
          <input class="input" name="email" type="email" required autocomplete="username" placeholder="Email" aria-label="Email" value={form && 'email' in form ? form.email ?? '' : ''} />
          <input class="input" name="password" type="password" required autocomplete="current-password" placeholder="Password" aria-label="Password" />
          <button class="btn">Sign in</button>
        </form></section>
    {:else if data.forbidden}
      <section class="bk-panel"><h2>Not for this account</h2><p>{data.error ?? 'This page is for DIRO staff.'}</p><form method="POST" action="?/signout"><button class="btn btn--secondary">Sign in with another account</button></form></section>
    {:else}
      <nav class="bk-seg" aria-label="Operations">{#each tabs as [id, label]}<a href="?tab={id}" class:on={data.tab === id}>{label}</a>{/each}</nav>

      {#if !data.mfaOn && data.tab !== 'security'}<p class="bk-sandbox">Switch on your authenticator under <a href="?tab=security">Authenticator</a>: changes here need a code from it.</p>{/if}
      {#if form && 'done' in form && form.done}<p class="alert alert--success" role="status">{form.done}</p>{/if}
      {#if form && 'message' in form && form.message}<p class="alert alert--error" role="alert">{form.message}</p>{/if}
      {#if data.error}<p class="alert alert--error" role="alert">{data.error}</p>{/if}

      {#if ['providers', 'operations'].includes(data.tab) && data.mfaOn}
        <label class="code">Authenticator code for changes <input class="input" bind:value={code} inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="123456" /></label>
      {/if}

      {#if 'overview' in data && data.overview}
        {@const o = data.overview}
        <section class="bk-tiles">
          <div class="bk-tile"><span class="bk-asset">Merchants with payments</span><b>{o.merchants}</b><em>{o.customers} payer accounts</em></div>
          <div class="bk-tile"><span class="bk-asset">Failed, last 24 h</span><b>{o.failedLast24h}</b><em>{o.disputesOpen} open disputes</em></div>
          <div class="bk-tile"><span class="bk-asset">Webhook deliveries</span><b>{o.deliveriesPending} waiting</b><em>{o.deliveriesDead} gave up</em></div>
          <div class="bk-tile"><span class="bk-asset">Ledger</span><b>{o.ledgerBalanced ? 'Balanced' : 'Check it'}</b><em>Live payments: {o.liveApproved ? 'approved' : 'off'}</em></div>
        </section>
        <div class="bk-grid2">
          <section class="bk-panel"><h2>Health</h2>
            <ul class="bk-list">{#each 'health' in data ? data.health ?? [] : [] as h}<li class="bk-row"><span class="bk-what"><b>{h.check}</b><em>{h.detail}</em></span><span class="bk-status {h.ok ? 'completed' : 'failed'}">{h.ok ? 'OK' : 'Problem'}</span></li>{/each}</ul>
          </section>
          <section class="bk-panel"><h2>Volume (paid)</h2>
            {#if o.volume.length}<table class="tbl"><thead><tr><th>Currency</th><th class="num">Paid</th><th class="num">Refunded</th><th class="num">Count</th></tr></thead><tbody>
              {#each o.volume as v}<tr><td>{v.currency}</td><td class="num">{diroMoney(v.gross, v.currency)}</td><td class="num">{diroMoney(v.refunded, v.currency)}</td><td class="num">{v.count}</td></tr>{/each}</tbody></table>
            {:else}<p class="bk-empty">No paid payments yet.</p>{/if}
            <p class="muted small">By status: {Object.entries(o.paymentsByStatus).map(([k, v]) => `${statusLabel(k)} ${v}`).join(' · ') || 'none'}</p>
          </section>
        </div>
      {:else if 'providers' in data && data.providers}
        {#each data.providers as pr}
          <section class="bk-panel">
            <div class="top"><h2>{pr.provider === 'mollie' ? 'Mollie' : pr.provider === 'stripe' ? 'Stripe' : pr.provider} · {pr.mode}</h2>
              <span class="bk-status {pr.configured && pr.enabled ? 'completed' : 'failed'}">{!pr.configured ? 'No keys' : pr.enabled ? 'On' : 'Off'}</span></div>
            {#if pr.problem}<p class="muted">{pr.problem}</p>{/if}
            {#if pr.mode === 'live' && !pr.liveApproved}<p class="muted">Live payments are off until DIRO's live approval is set (Diro:LiveApproved).</p>{/if}
            <form method="POST" action="?/switch" use:enhance class="row" on:submit={confirmed(`Switch ${pr.provider} ${pr.mode} ${pr.enabled ? 'off' : 'on'}?`)}>
              <input type="hidden" name="provider" value={pr.provider} /><input type="hidden" name="mode" value={pr.mode} /><input type="hidden" name="enabled" value={String(!pr.enabled)} /><input type="hidden" name="code" value={code} />
              <button class="btn btn--secondary btn--sm">{pr.enabled ? 'Switch provider off' : 'Switch provider on'}</button>
            </form>
            <div class="methods">
              {#each pr.provider === 'wero' ? ['wero'] : pr.provider === 'stripe' ? METHODS.filter((x) => x !== 'wero') : METHODS as m}
                {@const s = pr.methods.find((x) => x.method === m)}
                {@const on = s ? s.enabled : true}
                <form method="POST" action="?/switch" use:enhance class="method">
                  <input type="hidden" name="provider" value={pr.provider} /><input type="hidden" name="mode" value={pr.mode} /><input type="hidden" name="method" value={m} />
                  <input type="hidden" name="enabled" value={String(!on)} /><input type="hidden" name="code" value={code} />
                  <span><b>{m}</b> <em>{on ? (s ? 'on' : 'on (default)') : 'off'}</em></span><button class="link">{on ? 'Turn off' : 'Turn on'}</button>
                </form>
              {/each}
            </div>
            <p class="muted small">A method is only offered when the provider also reports it as active for the account. Turning it on here can't add what the provider hasn't switched on.</p>
          </section>
        {/each}
      {:else if 'payments' in data && data.payments}
        {#if data.payment}
          {@const x = data.payment}
          <section class="bk-panel">
            <div class="top"><h2>{x.description}</h2><a class="btn btn--secondary btn--sm" href="?tab=payments">All payments</a></div>
            <dl class="bk-kv"><dt>Status</dt><dd><span class="bk-status {x.status}">{statusLabel(x.status)}</span></dd><dt>Amount</dt><dd>{x.amountDisplay}</dd>
              <dt>Merchant</dt><dd>{x.merchantName}</dd><dt>Provider</dt><dd>{x.provider} {x.providerPaymentId ?? ''}</dd><dt>Mode</dt><dd>{x.mode}</dd><dt>Id</dt><dd><code>{x.id}</code></dd></dl>
            <form method="POST" action="?/reconcile" use:enhance class="row"><input type="hidden" name="id" value={x.id} /><button class="btn btn--secondary btn--sm">Read back from {x.provider}</button></form>
            {#if x.history?.length}<h3>History</h3><ol class="hist">{#each x.history as h}<li><b>{h.from} → {h.to}</b> <span class="muted">{h.source}{h.providerStatus ? ` (${h.providerStatus})` : ''} · {short(h.at)}{h.note ? ` · ${h.note}` : ''}</span></li>{/each}</ol>{/if}
          </section>
        {:else}
          <section class="bk-panel">
            <form method="GET" class="row"><input type="hidden" name="tab" value="payments" />
              <input class="input grow" name="q" value={data.q.search} placeholder="Payment id, reference or description" aria-label="Search" />
              <select class="input" name="status" value={data.q.status} aria-label="Status"><option value="">Any status</option>{#each ['pending', 'processing', 'authorized', 'paid', 'failed', 'cancelled', 'expired', 'partially_refunded', 'refunded', 'disputed'] as s}<option value={s}>{statusLabel(s)}</option>{/each}</select>
              <select class="input" name="provider" value={data.q.provider} aria-label="Provider"><option value="">Any provider</option><option>mollie</option><option>stripe</option></select>
              <select class="input" name="mode" value={data.q.mode} aria-label="Mode"><option value="">Test and live</option><option>test</option><option>live</option></select>
              <button class="btn btn--secondary">Filter</button></form>
            {#if data.payments.items.length}
              <div class="table-wrap"><table class="tbl"><thead><tr><th>Made</th><th>Merchant</th><th>Payment</th><th>Status</th><th class="num">Amount</th></tr></thead><tbody>
                {#each data.payments.items as x}<tr><td class="muted">{short(x.createdAt)}</td><td>{x.merchantName}<span class="sub">{x.mode}</span></td><td><a href={q({ payment: x.id })}>{x.id}</a><span class="sub">{x.method ?? '—'} · {x.provider}</span></td><td><span class="bk-status {x.status}">{statusLabel(x.status)}</span></td><td class="num">{x.amountDisplay}</td></tr>{/each}
              </tbody></table></div>
            {:else}<p class="bk-empty">No payments.</p>{/if}
          </section>
        {/if}
      {:else if 'disputes' in data && data.disputes}
        <section class="bk-panel"><h2>Disputes</h2>
          {#if data.disputes.length}<table class="tbl"><thead><tr><th>Opened</th><th>Merchant</th><th>Payment</th><th>Status</th><th class="num">Amount</th></tr></thead><tbody>
            {#each data.disputes as d}<tr><td>{short(d.createdAt)}</td><td>{d.merchantName}</td><td>{d.paymentId}<span class="sub">{d.provider} {d.providerDisputeId}</span></td><td>{d.status}{#if d.reason}<span class="sub">{d.reason}</span>{/if}</td><td class="num">{diroMoney(d.amount, d.currency)}</td></tr>{/each}</tbody></table>
          {:else}<p class="bk-empty">No disputes.</p>{/if}</section>
        <section class="bk-panel"><div class="top"><h2>Provider events</h2><nav class="bk-seg small">{#each ['', 'applied', 'duplicate', 'rejected', 'ignored'] as o}<a href={q({ outcome: o })}>{o || 'All'}</a>{/each}</nav></div>
          {#if data.events?.items.length}<div class="table-wrap"><table class="tbl"><thead><tr><th>At</th><th>Provider</th><th>Event</th><th>Outcome</th></tr></thead><tbody>
            {#each data.events.items as e}<tr><td class="muted">{short(e.at)}</td><td>{e.provider}</td><td><code>{e.type}</code><span class="sub">{e.objectId ?? ''} · {e.eventId}</span></td><td>{e.outcome}{#if e.detail}<span class="sub">{e.detail}</span>{/if}</td></tr>{/each}</tbody></table></div>
          {:else}<p class="bk-empty">No provider events.</p>{/if}</section>
        <section class="bk-panel"><div class="top"><h2>Webhook deliveries</h2><nav class="bk-seg small">{#each ['', 'pending', 'failed', 'dead', 'delivered'] as s}<a href={q({ delivery: s })}>{s || 'All'}</a>{/each}</nav></div>
          {#if data.deliveries?.items.length}<div class="table-wrap"><table class="tbl"><thead><tr><th>Event</th><th>Endpoint</th><th>Status</th><th>Tries</th><th></th></tr></thead><tbody>
            {#each data.deliveries.items as d}<tr><td><code>{d.eventType}</code><span class="sub">{short(d.createdAt)}</span></td><td class="url">{d.url}</td><td>{statusLabel(d.status)}{#if d.lastError}<span class="sub">{d.lastError}</span>{/if}</td><td>{d.attempts}</td>
              <td class="num">{#if d.status !== 'delivered'}<form method="POST" action="?/retry" use:enhance><input type="hidden" name="id" value={d.id} /><input type="hidden" name="code" value={code} /><button class="link">Retry</button></form>{/if}</td></tr>{/each}</tbody></table></div>
          {:else}<p class="bk-empty">No deliveries.</p>{/if}</section>
      {:else if 'keys' in data && data.keys}
        <section class="bk-panel"><h2>API keys in use</h2>
          {#if data.keys.length}<div class="table-wrap"><table class="tbl"><thead><tr><th>Merchant</th><th>Key</th><th>Last used</th><th>State</th></tr></thead><tbody>
            {#each data.keys as k}<tr><td>{k.merchant}<span class="sub">{k.name}</span></td><td><code>{k.prefix}</code><span class="sub">{k.mode} · {k.kind}</span></td><td>{short(k.lastUsedAtUtc) || 'Never'}</td><td>{k.revokedAtUtc ? 'Revoked' : 'Active'}</td></tr>{/each}</tbody></table></div>
          {:else}<p class="bk-empty">No keys yet.</p>{/if}</section>
        <section class="bk-panel"><h2>Audit</h2>
          {#if 'audit' in data && data.audit?.length}<ul class="bk-list">{#each data.audit as a}<li class="bk-row"><span class="bk-what"><b>{a.action}</b><em>{a.entityName} {a.entityId} · {a.userEmail ?? 'system'} · {short(a.at)}</em></span></li>{/each}</ul>
          {:else}<p class="bk-empty">Nothing yet.</p>{/if}</section>
      {:else if 'ledger' in data && data.ledger}
        {@const l = data.ledger}
        <section class="bk-panel"><div class="top"><h2>Ledger check</h2><span class="bk-status {l.balanced ? 'completed' : 'failed'}">{l.balanced ? 'Balanced' : 'Unbalanced'}</span></div>
          <p class="muted">{l.transactions} transactions. A record of what the providers collected and owe; it is not money DIRO holds. Entries are never changed: mistakes are corrected with reversing entries.</p>
          {#each l.problems as pr}<p class="alert alert--error">{pr}</p>{/each}
          {#if l.balances.length}<div class="table-wrap"><table class="tbl"><thead><tr><th>Account</th><th class="num">Balance</th></tr></thead><tbody>
            {#each l.balances as b}<tr><td><code>{b.account}</code></td><td class="num">{diroMoney(b.balance, b.currency)}</td></tr>{/each}</tbody></table></div>{/if}
        </section>
        <section class="bk-panel"><h2>Record a provider payout</h2>
          <p class="muted">From the provider's settlement report, after the money reached the merchant. It only records it.</p>
          <form method="POST" action="?/settle" use:enhance class="grid">
            <input class="input" name="merchant" required placeholder="Merchant account (C-…)" aria-label="Merchant" />
            <select class="input" name="provider" aria-label="Provider"><option>mollie</option><option>stripe</option></select>
            <input class="input" name="providerSettlementId" required placeholder="Provider's payout id" aria-label="Payout id" />
            <input class="input" name="amount" required inputmode="decimal" placeholder="Amount" aria-label="Amount" />
            <select class="input" name="currency" aria-label="Currency"><option>EUR</option><option>USD</option><option>GBP</option></select>
            <select class="input" name="mode" aria-label="Mode"><option>test</option><option>live</option></select>
            <input class="input" name="code" required inputmode="numeric" maxlength="6" placeholder="Authenticator code" aria-label="Authenticator code" />
            <button class="btn">Record payout</button>
          </form></section>
      {:else if data.tab === 'security'}
        <section class="bk-panel"><h2>Authenticator</h2>
          {#if data.mfaOn}<p>Your authenticator is on. Each code works once.</p>
          {:else if form && 'setupSecret' in form && form.setupSecret}
            <p>Scan this with your authenticator app, or enter the key, then type the code it shows.</p>
            <div class="mfa"><div class="qr">{@html form.setupQr}</div><code>{form.setupSecret}</code></div>
            <form method="POST" action="?/mfaConfirm" use:enhance class="row"><input class="input" name="code" required inputmode="numeric" maxlength="6" placeholder="123456" aria-label="Code" /><button class="btn">Switch on</button></form>
          {:else}
            <p>Changes to providers, retries and payouts need a code from an authenticator app.</p>
            <form method="POST" action="?/mfaSetup" use:enhance><button class="btn">Set up authenticator</button></form>
          {/if}
        </section>
      {/if}
    {/if}
  </div>
</div>

<style>
  .wrap { padding-block: 2rem 4rem; }
  .who { display: flex; gap: 0.75rem; align-items: center; }
  .signin { max-width: 26rem; }
  .stack { display: grid; gap: 0.75rem; }
  .top { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 1rem; flex-wrap: wrap; }
  .top h2 { margin: 0; }
  h3 { font-size: 0.9375rem; margin: 1.25rem 0 0.5rem; }
  .sub { display: block; font-size: 0.75rem; color: var(--ad-muted); }
  .muted { color: var(--ad-muted); }
  .small { font-size: 0.8125rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.5rem; margin: 0.75rem 0; }
  .grow { flex: 1 1 16rem; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr)); gap: 0.5rem; }
  .code { display: flex; align-items: center; gap: 0.75rem; font-size: 0.875rem; font-weight: 600; }
  .code .input { max-width: 9rem; }
  .methods { display: grid; grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr)); gap: 0.5rem; margin-top: 0.75rem; }
  .method { display: flex; justify-content: space-between; align-items: center; padding: 0.6rem 0.85rem; border: 1px solid var(--ad-border); border-radius: var(--radius-md); font-size: 0.875rem; }
  .method em { font-style: normal; color: var(--ad-muted); font-size: 0.8125rem; }
  .link { background: none; border: 0; padding: 0; font: inherit; font-size: 0.8125rem; font-weight: 600; color: var(--ad-ink); text-decoration: underline; cursor: pointer; }
  .url { max-width: 16rem; overflow-wrap: anywhere; font-size: 0.8125rem; }
  .hist { padding-left: 1.25rem; font-size: 0.875rem; display: grid; gap: 0.35rem; }
  .mfa { display: flex; gap: 1.5rem; align-items: center; flex-wrap: wrap; margin: 1rem 0; }
  .qr { width: 160px; } .qr :global(svg) { width: 100%; height: auto; display: block; }
  .bk-row > .bk-status { flex: none; }
  .bk-status.paid, .bk-status.refunded, .bk-status.partially_refunded { background: var(--ad-success-bg); color: #1d5737; }
  .bk-status.expired, .bk-status.disputed { background: var(--ad-error-bg); color: #8e1c1c; }
</style>
