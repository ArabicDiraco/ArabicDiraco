<script lang="ts">
  import type { PageData } from './$types';
  import { activityLabel, amountText, dateTime } from '$lib/bank';
  import Coin from '$lib/components/bank/Coin.svelte';
  import BankGate from '$lib/components/bank/BankGate.svelte';

  /** Banking activity: money in and out of every account and wallet, newest first, grouped by day. */
  export let data: PageData;

  $: overview = data.overview;
  $: active = overview?.customer.status === 'active';
  $: accounts = overview?.accounts ?? [];
  $: items = data.activity.items;
  $: groups = items.reduce<{ day: string; items: typeof items }[]>((acc, r) => {
    const day = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(r.postedAtUtc));
    const last = acc[acc.length - 1];
    if (last && last.day === day) last.items.push(r);
    else acc.push({ day, items: [r] });
    return acc;
  }, []);
  $: pages = Math.max(1, Math.ceil(data.activity.total / data.activity.pageSize));
  const dateOnly = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso));
  const timeOnly = (iso: string) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }).format(new Date(iso));
  const link = (account: string | null, page = 1) => {
    const p = new URLSearchParams();
    if (account) p.set('account', account);
    if (page > 1) p.set('page', String(page));
    const q = p.toString();
    return q ? `?${q}` : '?';
  };
</script>

<svelte:head>
  <title>Activity — Diraco Pay</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<div class="bk-page">
  <header class="bk-head">
    <div>
      <h1>Activity</h1>
      <p>Everything in and out of your accounts and wallets. <a href="/dashboard/receipts">Invoice payments</a> have their own list.</p>
    </div>
  </header>

  {#if active && overview}
    {#if accounts.length > 1}
      <nav class="bk-seg filter" aria-label="Account">
        <a class:on={!data.accountId} href={link(null)} aria-current={!data.accountId ? 'page' : undefined} data-sveltekit-noscroll>All</a>
        {#each accounts as a}
          <a class:on={data.accountId === a.id} href={link(a.id)} aria-current={data.accountId === a.id ? 'page' : undefined} data-sveltekit-noscroll>{a.currency} · {a.name}</a>
        {/each}
      </nav>
    {/if}

    <section class="bk-panel" aria-label="Activity">
      {#if data.failed}
        <p class="alert alert--error">Activity can’t be loaded right now. Try again in a moment.</p>
      {:else if groups.length}
        <!-- desktop: a statement table -->
        <table class="tbl">
          <thead><tr><th scope="col">Date</th><th scope="col">Description</th><th scope="col">Account</th><th scope="col" class="num">Amount</th><th scope="col" class="num">Balance</th></tr></thead>
          <tbody>
            {#each items as r}
              <tr>
                <td class="when"><b>{dateOnly(r.postedAtUtc)}</b><span>{timeOnly(r.postedAtUtc)} UTC</span></td>
                <td class="what"><b>{r.description || activityLabel(r.kind)}</b><span>{activityLabel(r.kind)} · {r.transactionReference}</span></td>
                <td><span class="acc"><Coin currency={r.currency} />{r.currency} · …{r.accountNumber.slice(-4)}</span></td>
                <td class="num amt" class:in={!r.amount.startsWith('-')}>{r.amount.startsWith('-') ? '' : '+'}{amountText(r.amount, r.currency)} {r.currency}</td>
                <td class="num bal">{amountText(r.balanceAfter, r.currency)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
        <!-- tablets and phones: grouped by day -->
        <div class="byday">
        {#each groups as g}
          <p class="day">{g.day}</p>
          <ul class="bk-list">
            {#each g.items as r}
              <li class="bk-row">
                <Coin currency={r.currency} />
                <span class="bk-what"><b>{r.description || activityLabel(r.kind)}</b><em>{activityLabel(r.kind)} · {r.accountNumber} · {dateTime(r.postedAtUtc)}</em></span>
                <span class="end">
                  <span class="bk-amt" class:in={!r.amount.startsWith('-')}>{r.amount.startsWith('-') ? '' : '+'}{amountText(r.amount, r.currency)} {r.currency}</span>
                  <em>Balance {amountText(r.balanceAfter, r.currency)}</em>
                </span>
              </li>
            {/each}
          </ul>
        {/each}
        </div>
        {#if pages > 1}
          <nav class="pager" aria-label="Pages">
            {#if data.activity.page > 1}<a class="btn btn--secondary" href={link(data.accountId, data.activity.page - 1)}>Newer</a>{:else}<span></span>{/if}
            <span>Page {data.activity.page} of {pages}</span>
            {#if data.activity.page < pages}<a class="btn btn--secondary" href={link(data.accountId, data.activity.page + 1)}>Older</a>{:else}<span></span>{/if}
          </nav>
        {/if}
      {:else}
        <p class="bk-empty">No activity yet. <a href="/dashboard/receive">Receive money or crypto</a> to get started.</p>
      {/if}
    </section>
  {:else}
    <BankGate />
  {/if}
</div>

<style>
  .day { margin: 1.25rem 0 0.25rem; font-size: 0.8125rem; font-weight: 600; color: var(--ad-muted); }
  .day:first-child { margin-top: 0; }
  .end { display: grid; justify-items: end; }
  .end em { font-style: normal; font-size: 0.75rem; color: var(--ad-muted); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .filter { justify-self: start; max-width: 100%; }
  .tbl { display: none; width: 100%; border-collapse: collapse; font-size: 0.875rem; }
  .tbl th { padding: 0.625rem 0.75rem; text-align: left; font-size: 0.75rem; font-weight: 600; color: var(--ad-muted); background: var(--ad-fill); }
  .tbl th:first-child { border-radius: 10px 0 0 10px; }
  .tbl th:last-child { border-radius: 0 10px 10px 0; }
  .tbl td { padding: 0.75rem; border-bottom: 1px solid var(--ad-line); vertical-align: middle; }
  .tbl tr:last-child td { border-bottom: 0; }
  .tbl td > span:not(.acc) { display: block; font-size: 0.75rem; color: var(--ad-muted); }
  .tbl .when { white-space: nowrap; }
  .tbl .what { width: 45%; max-width: 0; }
  .tbl .what b, .tbl .what span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tbl .acc { display: inline-flex; align-items: center; gap: 0.5rem; font-size: 0.8125rem; white-space: nowrap; }
  .tbl .acc :global(.bk-coin) { width: 1.5rem; height: 1.5rem; font-size: 0.5rem; }
  .tbl .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .tbl .amt { font-weight: 600; }
  .tbl .amt.in { color: var(--ad-success); }
  .tbl .bal { color: var(--ad-muted); }
  @media (min-width: 1024px) {
    .tbl { display: table; }
    .byday { display: none; }
  }
  .pager { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-top: 1.25rem; font-size: 0.875rem; color: var(--ad-muted); }
</style>
