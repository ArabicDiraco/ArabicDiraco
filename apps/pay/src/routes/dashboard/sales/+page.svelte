<script lang="ts">
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { enhance } from '$app/forms';
  import type { ActionData, PageData } from './$types';
  import { amountText, ASSET_NAMES, dateTime, NETWORK_NAMES } from '$lib/bank';
  import BankGate from '$lib/components/bank/BankGate.svelte';
  import SalesChart from '$lib/components/bank/SalesChart.svelte';

  /** Sales of a business: totals per currency, sales per day, and every payment as a table, filterable by link. */
  export let data: PageData;
  export let form: ActionData;

  $: canRefund = ['owner', 'admin', 'approver'].includes($page.data.membership?.role ?? '');
  let refunding = '';
  const refundable = (x: { method: string; refunded?: string | null }) => x.method === 'card' && !x.refunded;
  function confirmRefund(e: SubmitEvent, x: { amount: string; currency: string; payerName: string }) {
    if (!confirm(`Refund ${x.amount} ${x.currency} to ${x.payerName}? The full amount goes back to their card and comes off your balance.`)) e.preventDefault();
  }

  $: active = $page.data.overview?.customer.status === 'active';
  $: business = $page.data.membership?.type === 'business';
  $: currencies = (data.sales?.totals ?? []).map((t) => t.currency);
  let chosen = '';
  $: cur = currencies.includes(chosen) ? chosen : currencies[0] ?? 'AED';
  $: totals = data.sales?.totals.find((t) => t.currency === cur);
  $: days = (data.sales?.days ?? []).filter((d) => d.currency === cur);
  $: p = data.payments;
  $: pages = p ? Math.max(1, Math.ceil(p.total / p.pageSize)) : 1;
  const method = (x: { method: string; cryptoAsset: string | null; cryptoNetwork: string | null }) =>
    x.method === 'card' ? 'Card' : `${x.cryptoAsset} · ${NETWORK_NAMES[x.cryptoNetwork ?? ''] ?? x.cryptoNetwork}`;
  function setLink(e: Event) {
    const id = (e.currentTarget as HTMLSelectElement).value;
    goto(id ? `?link=${id}` : '?', { noScroll: true, keepFocus: true });
  }
  const pageHref = (n: number) => `?page=${n}${data.linkId ? `&link=${data.linkId}` : ''}`;
</script>

<svelte:head>
  <title>Sales — Diraco Pay</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<div class="bk-page">
  <header class="bk-head rise">
    <div>
      <h1>Sales</h1>
      <p>Everything customers paid through your payment links and QR codes.</p>
    </div>
    {#if active && business}<div class="bk-actions"><a href="/dashboard/get-paid?new=link" class="btn">Get paid</a></div>{/if}
  </header>

  {#if !active || !business}
    <BankGate />
  {:else}
    <section class="bk-panel rise" style="--d: 60ms" aria-labelledby="sum-title">
      <div class="top">
        <h2 id="sum-title">Last 14 days</h2>
        {#if currencies.length > 1}
          <div class="bk-seg small" role="group" aria-label="Currency">
            {#each currencies as c}<button type="button" class:on={c === cur} aria-pressed={c === cur} on:click={() => (chosen = c)}>{c}</button>{/each}
          </div>
        {/if}
      </div>
      <dl class="totals">
        <div><dt>Today</dt><dd>{amountText(totals?.today ?? '0.00', cur)} <small>{cur}</small></dd></div>
        <div><dt>7 days</dt><dd>{amountText(totals?.week ?? '0.00', cur)} <small>{cur}</small></dd></div>
        <div><dt>30 days</dt><dd>{amountText(totals?.month ?? '0.00', cur)} <small>{cur}</small></dd></div>
        <div><dt>After fees (30 days)</dt><dd>{amountText(totals?.netMonth ?? '0.00', cur)} <small>{cur}</small></dd></div>
        <div><dt>Payments (30 days)</dt><dd>{totals?.countMonth ?? 0}</dd></div>
      </dl>
      {#if days.some((d) => Number(d.amount) > 0)}
        <SalesChart {days} currency={cur} />
      {:else}
        <p class="bk-empty">No sales in {ASSET_NAMES[cur] ?? cur} in the last 14 days.</p>
      {/if}
    </section>

    {#if form && 'refunded' in form && form.refunded}<p class="alert alert--success" role="status">Refunded: {form.refunded}</p>{/if}
    {#if form && 'message' in form && form.message}<p class="alert alert--error" role="alert">{form.message}</p>{/if}
    <section class="bk-panel rise" style="--d: 120ms" aria-labelledby="pay-title">
      <div class="top">
        <h2 id="pay-title">Payments{p ? ` (${p.total})` : ''}</h2>
        <label class="filter"><span class="sr-only">Link</span>
          <select class="input" value={data.linkId ?? ''} on:change={setLink}>
            <option value="">All links and QR codes</option>
            {#each data.links as l}<option value={l.id}>{l.title}</option>{/each}
          </select>
        </label>
      </div>
      {#if p?.items.length}
        <div class="table-wrap">
          <table class="tbl">
            <thead><tr><th scope="col">Date</th><th scope="col">Customer</th><th scope="col" class="lk">Link</th><th scope="col">Paid with</th><th scope="col" class="num">Amount</th><th scope="col" class="num">You get</th></tr></thead>
            <tbody>
              {#each p.items as x}
                <tr>
                  <td class="muted">{#each dateTime(x.createdAtUtc).replace(' UTC', '').split(', ') as part, i}{#if i}<span class="sub">{part}</span>{:else}{part}{/if}{/each}</td>
                  <td><b>{x.payerName}</b>{#if x.payerEmail}<span class="sub">{x.payerEmail}</span>{/if}</td>
                  <td class="ttl lk"><span class="one">{x.linkTitle}</span><span class="sub">{x.reference}</span></td>
                  <td class="pw">{method(x)}{#if x.cryptoAmount}<span class="sub">{amountText(x.cryptoAmount, x.cryptoAsset ?? '')} {x.cryptoAsset}</span>{/if}</td>
                  <td class="num">{amountText(x.amount, x.currency)} {x.currency}<span class="sub">fee {amountText(x.fee, x.currency)}</span></td>
                  <td class="num">
                    {#if x.refunded}<s>+{amountText(x.net, x.currency)}</s><span class="sub">Refunded</span>
                    {:else}<span class="in">+{amountText(x.net, x.currency)}</span>{/if}
                    {#if canRefund && refundable(x)}
                      <form method="POST" action="?/refund" class="refund" on:submit={(e) => confirmRefund(e, x)}
                        use:enhance={() => { refunding = x.id; return async ({ update }) => { refunding = ''; await update({ reset: false }); }; }}>
                        <input type="hidden" name="id" value={x.id} />
                        <button class="link" disabled={refunding === x.id} aria-label="Refund {x.amount} {x.currency} to {x.payerName}">{refunding === x.id ? 'Refunding…' : 'Refund'}</button>
                      </form>
                    {/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        <ul class="bk-list cards">
          {#each p.items as x}
            <li class="bk-row">
              <span class="bk-icon" aria-hidden="true">{x.method === 'card' ? '▭' : '◈'}</span>
              <span class="bk-what"><b>{x.payerName}</b><em>{x.linkTitle} · {method(x)} · {dateTime(x.createdAtUtc)}</em></span>
              <span class="bk-amt" class:in={!x.refunded}>{#if x.refunded}Refunded{:else}+{amountText(x.amount, x.currency)} {x.currency}{/if}
                {#if canRefund && refundable(x)}
                  <form method="POST" action="?/refund" class="refund" on:submit={(e) => confirmRefund(e, x)}
                    use:enhance={() => { refunding = x.id; return async ({ update }) => { refunding = ''; await update({ reset: false }); }; }}>
                    <input type="hidden" name="id" value={x.id} />
                    <button class="link" disabled={refunding === x.id} aria-label="Refund {x.amount} {x.currency} to {x.payerName}">{refunding === x.id ? 'Refunding…' : 'Refund'}</button>
                  </form>
                {/if}
              </span>
            </li>
          {/each}
        </ul>
        {#if pages > 1}
          <nav class="pager" aria-label="Pages">
            {#if p.page > 1}<a class="btn btn--secondary btn--sm" href={pageHref(p.page - 1)}>Previous</a>{/if}
            <span>Page {p.page} of {pages}</span>
            {#if p.page < pages}<a class="btn btn--secondary btn--sm" href={pageHref(p.page + 1)}>Next</a>{/if}
          </nav>
        {/if}
      {:else}
        <p class="bk-empty">No payments yet{data.linkId ? ' on this link' : ''}.</p>
      {/if}
    </section>
  {/if}
</div>

<style>
  .top { display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap; margin-bottom: 1rem; }
  .top h2 { margin: 0; }
  .small button { padding: 0.3125rem 0.75rem; font-size: 0.8125rem; }
  .filter select { min-width: 14rem; }

  .totals { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 1rem; margin: 0 0 1.25rem; }
  .totals div { min-width: 0; }
  .totals dt { font-size: 0.8125rem; color: var(--ad-muted); }
  .totals dd { margin: 0.25rem 0 0; font-family: var(--ad-heading-font); font-size: 1.375rem; font-weight: 600; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .totals small { font-size: 0.75rem; color: var(--ad-muted); }

  .table-wrap { overflow-x: auto; }
  .tbl { width: 100%; border-collapse: collapse; font-size: 0.875rem; }
  .tbl th { padding: 0.625rem; text-align: left; font-size: 0.75rem; font-weight: 600; color: var(--ad-muted); background: var(--ad-fill); white-space: nowrap; }
  .tbl th:first-child { border-radius: 10px 0 0 10px; }
  .tbl th:last-child { border-radius: 0 10px 10px 0; }
  .tbl td { padding: 0.75rem 0.625rem; border-bottom: 1px solid var(--ad-line); vertical-align: top; }
  .tbl tr:last-child td { border-bottom: 0; }
  .tbl .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .tbl .muted { color: var(--ad-muted); white-space: nowrap; }
  .tbl .in { color: var(--ad-success); font-weight: 600; }
  .tbl .sub { display: block; font-size: 0.75rem; font-weight: 400; color: var(--ad-muted); }
  .tbl .ttl { max-width: 9rem; }
  .tbl .pw { white-space: nowrap; }
  .refund { margin-top: 0.25rem; text-align: right; }
  .refund .link { padding: 0; border: 0; background: none; font: inherit; font-size: 0.75rem; font-weight: 600; color: var(--ad-text); text-decoration: underline; text-underline-offset: 2px; cursor: pointer; }
  .refund .link:disabled { color: var(--ad-muted); cursor: default; }
  .tbl s { color: var(--ad-muted); font-weight: 400; }
  .tbl .one { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tbl th:first-child::after { content: ' (UTC)'; font-weight: 400; }
  .cards { display: none; }
  .pager { display: flex; justify-content: center; align-items: center; gap: 1rem; margin-top: 1rem; font-size: 0.875rem; color: var(--ad-muted); }

  @media (max-width: 1180px) {
    .tbl .lk { display: none; }
  }
  @media (max-width: 960px) {
    .totals { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  @media (max-width: 760px) {
    .table-wrap { display: none; }
    .cards { display: grid; }
    .filter, .filter select { width: 100%; min-width: 0; }
  }
</style>
