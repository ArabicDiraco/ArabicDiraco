<script lang="ts">
  import { activityLabel, amountText, ASSET_NAMES, isCrypto, type BankActivity, type BankCard, type BankOverview, type BankStatement, type BankTransfer } from '$lib/bank';
  import CardFace from './CardFace.svelte';
  import Coin from './Coin.svelte';
  import SandboxNote from './SandboxNote.svelte';

  /**
   * The personal overview as an account summary: this month's statement of the chosen account (balance on the 1st,
   * money in and out, reserved, available), the card and what it can spend, payments still in progress and the posted
   * activity, monthly statements to download, common actions and the list of accounts and wallets.
   * Desktop: summary and activity on the left, actions and accounts on the right. Phone: one column, app style.
   */
  export let overview: BankOverview;
  export let accountId: string | null = null;
  export let activity: BankActivity[] = [];
  export let statement: BankStatement | null = null;
  export let pending: BankTransfer[] = [];
  export let card: BankCard | null | undefined = null;

  $: accounts = overview.accounts;
  $: main = accounts.find((a) => a.id === accountId) ?? accounts.find((a) => !isCrypto(a.currency)) ?? accounts[0];
  $: cur = main?.currency ?? '';
  $: decimals = main ? (main.balance.available.split('.')[1] ?? '').length : 2;
  $: fmt = (minor: number) => amountText((Math.abs(minor) / 10 ** decimals).toFixed(decimals), cur);
  $: cardSpend = -(statement?.lines ?? []).filter((r) => r.cardId && r.amountMinor < 0).reduce((t, r) => t + r.amountMinor, 0);
  $: held = main && !/^0(\.0+)?$/.test(main.balance.held);
  $: cardAccount = card ? accounts.find((a) => a.id === card?.accountId) : undefined;

  const short = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(iso));
  const monthLong = (y: number, m: number) => new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m, 1)));
  const todayKey = new Date().toISOString().slice(0, 10);
  const yesterdayKey = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const dayName = (iso: string) => { const k = iso.slice(0, 10); return k === todayKey ? 'Today' : k === yesterdayKey ? 'Yesterday' : short(iso); };
  $: openedOn = statement ? short(statement.from + 'T00:00:00Z') : '';

  /** Months since the account was opened, newest first (at most twelve), each a statement to download. */
  $: months = (() => {
    if (!main) return [];
    const now = new Date(), start = new Date(main.createdAtUtc);
    const list: { key: string; name: string; range: string; current: boolean }[] = [];
    let y = now.getUTCFullYear(), m = now.getUTCMonth();
    while (list.length < 12 && (y > start.getUTCFullYear() || (y === start.getUTCFullYear() && m >= start.getUTCMonth()))) {
      const current = list.length === 0;
      const last = current ? now.getUTCDate() : new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
      const mon = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m, 1)));
      list.push({ key: `${y}-${String(m + 1).padStart(2, '0')}`, name: monthLong(y, m), range: `1–${last} ${mon}${current ? ' · so far' : ''}`, current });
      if (--m < 0) { m = 11; y--; }
    }
    return list;
  })();

  let tab: 'activity' | 'statements' = 'activity';
  $: posted = activity.slice(0, 10);
  const pendingLabel = (t: BankTransfer) => t.status === 'pending_approval' ? 'Waiting for approval' : t.status === 'compliance_review' ? 'Being checked' : 'On its way';
  const pendingTitle = (t: BankTransfer) => t.description || (t.beneficiaryName ? `To ${t.beneficiaryName}` : t.cryptoAddress ? `To ${t.cryptoAddress.slice(0, 8)}…${t.cryptoAddress.slice(-4)}` : t.toAccountNumber ? `To ${t.toAccountNumber}` : 'Payment');
</script>

{#if main}
  <div class="sum">
    <section class="bk-panel summary rise" style="--d: 40ms" aria-labelledby="sum-title">
      <header class="sum-head">
        <p class="eyebrow">Account summary</p>
        <h2 id="sum-title">{main.name} <span>· {ASSET_NAMES[cur] ?? cur}</span></h2>
        <p class="acc-no">{main.number}</p>
      </header>

      <div class="sum-body">
        <div class="stmt">
          <p class="cap">Available balance</p>
          <p class="big">{amountText(main.balance.available, cur)} <small>{cur}</small></p>

          {#if statement}
            <dl class="lines">
              <div><dt>Balance on {openedOn}</dt><dd>{amountText(statement.openingBalance, cur)}</dd></div>
              <div><dt>Money in</dt><dd class="in">+{amountText(statement.totalIn, cur)}</dd></div>
              <div><dt>Money out</dt><dd>−{amountText(statement.totalOut.replace('-', ''), cur)}</dd></div>
              {#if cardSpend > 0}<div class="sub"><dt>of which by card</dt><dd>{fmt(cardSpend)}</dd></div>{/if}
              <div class="tot"><dt>Balance today</dt><dd>{amountText(statement.closingBalance, cur)}</dd></div>
              <div><dt>Reserved for pending payments</dt><dd>{held ? '−' : ''}{amountText(main.balance.held, cur)}</dd></div>
              <div class="tot end"><dt>Available balance</dt><dd>{amountText(main.balance.available, cur)} {cur}</dd></div>
            </dl>
          {/if}

          <!-- phone: the main action as a pill, the others beside it -->
          <div class="m-acts">
            <a href="/dashboard/send" class="btn btn--block">Send money</a>
            <div class="m-more">
              <a href="/dashboard/receive?account={main.id}">Receive</a>
              <a href="/dashboard/send?tab=exchange">Exchange</a>
              <a href="/pay">Pay invoice</a>
              <a href="/dashboard/card">Card</a>
            </div>
          </div>
        </div>

        <aside class="spend" aria-label="Card">
          <CardFace {card} holder={overview.customer.legalName} href="/dashboard/card" />
          <dl class="spend-figs">
            {#if card && cardAccount}
              <div><dt>Available to spend</dt><dd>{amountText(cardAccount.balance.available, cardAccount.currency)} <small>{cardAccount.currency}</small></dd></div>
              <div><dt>Card</dt><dd class="st">{card.status === 'active' ? 'Active' : card.status === 'frozen' ? 'Frozen' : card.status === 'requested' ? 'Not active yet' : card.status}{card.dailyLimit ? ` · ${amountText(card.dailyLimit, card.currency)} a day` : ''}</dd></div>
            {:else}
              <div><dt>No card yet</dt><dd class="st">Order a virtual or physical card to pay online and in shops.</dd></div>
            {/if}
          </dl>
        </aside>
      </div>
    </section>

    <section class="bk-panel tabs rise" style="--d: 100ms">
      <div class="tablist" role="tablist" aria-label="Activity and statements">
        <button type="button" role="tab" id="t-act" aria-controls="p-act" aria-selected={tab === 'activity'} class:on={tab === 'activity'} on:click={() => (tab = 'activity')}>Recent activity</button>
        <button type="button" role="tab" id="t-st" aria-controls="p-st" aria-selected={tab === 'statements'} class:on={tab === 'statements'} on:click={() => (tab = 'statements')}>Statements</button>
      </div>

      {#if tab === 'activity'}
        <div role="tabpanel" id="p-act" aria-labelledby="t-act">
          {#if pending.length}
            <h3 class="grp">Pending</h3>
            <ul class="rows">
              {#each pending as t}
                <li>
                  <span class="d">{dayName(t.createdAtUtc)}</span>
                  <span class="w"><b>{pendingTitle(t)}</b><em>{pendingLabel(t)} · {t.reference}</em></span>
                  <span class="a">−{amountText(t.amount, t.currency)} {t.currency}</span>
                </li>
              {/each}
            </ul>
          {/if}
          <h3 class="grp">Posted</h3>
          {#if posted.length}
            <ul class="rows">
              {#each posted as r}
                <li>
                  <span class="d">{dayName(r.postedAtUtc)}</span>
                  <span class="w"><b>{r.description || activityLabel(r.kind)}</b><em>{activityLabel(r.kind)} · {r.transactionReference}</em></span>
                  <span class="a" class:in={r.amountMinor > 0}>{r.amountMinor > 0 ? '+' : ''}{amountText(r.amount, r.currency)} {r.currency}</span>
                </li>
              {/each}
            </ul>
            <a class="more" href="/dashboard/activity">See all activity</a>
          {:else}
            <p class="bk-empty">Nothing on this account yet. Receive money or crypto to get started.</p>
          {/if}
        </div>
      {:else}
        <div role="tabpanel" id="p-st" aria-labelledby="t-st">
          <ul class="rows st-rows">
            {#each months as mo}
              <li>
                <span class="w"><b>{mo.name}</b><em>{mo.range}</em></span>
                <a class="a dl" href="/dashboard/statement?account={main.id}&month={mo.key}" download data-sveltekit-reload>Download CSV</a>
              </li>
            {/each}
          </ul>
          <p class="note">Statements list every payment in and out of {main.name}, with the balance after each one.</p>
        </div>
      {/if}
    </section>

    <aside class="rail">
      <section class="bk-panel common rise" style="--d: 140ms" aria-labelledby="ca-title">
        <h2 id="ca-title" class="eyebrow">Common actions</h2>
        <ul class="links">
          <li><a href="/dashboard/send">Send money or crypto</a></li>
          <li><a href="/dashboard/receive?account={main.id}">Receive on {main.name}</a></li>
          <li><a href="/dashboard/send?tab=exchange">Exchange money and crypto</a></li>
          <li><a href="/pay">Pay a DIRACO invoice</a></li>
          <li><a href="/dashboard/card">{!card ? 'Order a card' : card.status === 'frozen' ? 'Unfreeze your card' : 'Freeze or manage your card'}</a></li>
          <li><a href="/dashboard/accounts">Open an account or wallet</a></li>
          <li><a href="/dashboard/profile">Edit your details</a></li>
        </ul>
      </section>

      <section class="bk-panel accts rise" style="--d: 180ms" aria-labelledby="ac-title">
        <h2 id="ac-title" class="eyebrow">Accounts</h2>
        <ul class="acc-list">
          {#each accounts as a}
            <li>
              <a href="?account={a.id}" data-sveltekit-noscroll aria-current={a.id === main.id ? 'true' : undefined}>
                <Coin currency={a.currency} />
                <span class="w"><b>{amountText(a.balance.available, a.currency)} <small>{a.currency}</small></b><em>{isCrypto(a.currency) ? ASSET_NAMES[a.currency] : a.name} · …{a.number.slice(-4)}</em></span>
              </a>
            </li>
          {/each}
        </ul>
      </section>
      <SandboxNote />
    </aside>
  </div>
{/if}

<style>
  .rise { animation: rise 0.6s cubic-bezier(0.2, 0.7, 0.2, 1) both; animation-delay: var(--d, 0ms); }
  @keyframes rise { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .rise { animation: none; } }

  .sum { display: grid; grid-template-columns: minmax(0, 1fr) minmax(16rem, 20rem); grid-template-areas: 'summary rail' 'tabs rail'; gap: 1.5rem; align-items: start; }
  .summary { grid-area: summary; padding: 0; overflow: hidden; }
  .tabs { grid-area: tabs; }
  .rail { grid-area: rail; display: grid; gap: 1.25rem; min-width: 0; }

  .eyebrow { margin: 0; font-size: 0.75rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--ad-muted); }
  .sum-head { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: baseline; gap: 0.25rem 1rem; padding: 1.25rem 1.75rem; border-bottom: 1px solid var(--ad-line); }
  .sum-head .eyebrow { grid-column: 1 / -1; }
  .sum-head h2 { margin: 0; font-size: 1.25rem; }
  .sum-head h2 span { font-weight: 500; color: var(--ad-muted); }
  .acc-no { margin: 0; font-size: 0.8125rem; color: var(--ad-muted); font-variant-numeric: tabular-nums; }

  .sum-body { display: grid; grid-template-columns: minmax(0, 1fr) minmax(15rem, 19rem); }
  .stmt { padding: 1.5rem 1.75rem 1.75rem; min-width: 0; }
  .cap { margin: 0; font-size: 0.8125rem; font-weight: 600; color: var(--ad-muted); }
  .big { margin: 0.375rem 0 1.25rem; font-family: var(--ad-heading-font); font-size: clamp(2.25rem, 3.4vw, 3rem); font-weight: 800; letter-spacing: -0.035em; line-height: 1; font-variant-numeric: tabular-nums; }
  .big small { font-size: 0.42em; font-weight: 700; letter-spacing: 0; color: var(--ad-muted); }

  .lines { margin: 0; font-size: 0.9375rem; }
  .lines div { display: flex; justify-content: space-between; gap: 1rem; padding: 0.5rem 0; }
  .lines dt { color: var(--ad-muted); }
  .lines dd { margin: 0; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .lines dd.in { color: var(--ad-success); }
  .lines .sub { padding-top: 0; }
  .lines .sub dt, .lines .sub dd { padding-left: 1rem; font-size: 0.8125rem; font-weight: 500; color: var(--ad-muted); }
  .lines .tot { border-top: 1px solid var(--ad-line); margin-top: 0.25rem; padding-top: 0.75rem; }
  .lines .tot dt { color: var(--ad-text); font-weight: 600; }
  .lines .end dd { font-family: var(--ad-heading-font); font-size: 1.125rem; font-weight: 800; }

  .spend { display: grid; align-content: start; gap: 1.25rem; padding: 1.5rem 1.75rem; background: var(--ad-fill); min-width: 0; }
  .spend-figs { display: grid; gap: 0.875rem; margin: 0; }
  .spend-figs dt { font-size: 0.75rem; font-weight: 600; color: var(--ad-muted); }
  .spend-figs dd { margin: 0.125rem 0 0; font-family: var(--ad-heading-font); font-size: 1.25rem; font-weight: 700; font-variant-numeric: tabular-nums; }
  .spend-figs dd small { font-size: 0.75rem; color: var(--ad-muted); }
  .spend-figs dd.st { font-family: inherit; font-size: 0.875rem; font-weight: 500; text-transform: none; }

  .m-acts { display: none; }

  .tablist { display: flex; gap: 1.75rem; margin: -0.25rem 0 1rem; border-bottom: 1px solid var(--ad-line); }
  .tablist button { position: relative; padding: 0.5rem 0 0.875rem; border: 0; background: none; font: inherit; font-size: 0.9375rem; font-weight: 600; color: var(--ad-muted); cursor: pointer; }
  .tablist button.on { color: var(--ad-text); }
  .tablist button.on::after { content: ''; position: absolute; left: 0; right: 0; bottom: -1px; height: 2px; border-radius: 2px; background: var(--ad-text); }
  .grp { margin: 1rem 0 0.25rem; font-size: 0.75rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--ad-muted); }
  .grp:first-child { margin-top: 0; }

  .rows { list-style: none; margin: 0; padding: 0; }
  .rows li { display: grid; grid-template-columns: 5.5rem minmax(0, 1fr) auto; align-items: center; gap: 1rem; padding: 0.75rem 0; border-bottom: 1px solid var(--ad-line); }
  .rows li:last-child { border-bottom: 0; }
  .rows .d { font-size: 0.8125rem; color: var(--ad-muted); white-space: nowrap; }
  .w { display: grid; min-width: 0; }
  .w b, .w em { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .w b { font-weight: 600; }
  .w em { font-style: normal; font-size: 0.75rem; color: var(--ad-muted); }
  .rows .a { font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; text-align: right; }
  .rows .a.in { color: var(--ad-success); }
  .st-rows li { grid-template-columns: minmax(0, 1fr) auto; }
  .dl, .more, .links a { color: var(--ad-text); font-weight: 600; }
  .dl { font-size: 0.875rem; }
  .more { display: inline-block; margin-top: 1rem; font-size: 0.875rem; }
  .note { margin: 0.75rem 0 0; font-size: 0.8125rem; color: var(--ad-muted); }

  .rail .bk-panel { padding: 1.25rem; }
  .links, .acc-list { list-style: none; margin: 0.75rem 0 0; padding: 0; }
  .links a { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; padding: 0.625rem 0; border-bottom: 1px solid var(--ad-line); font-size: 0.875rem; text-decoration: none; }
  .links li:last-child a { border-bottom: 0; }
  .links a::after { content: '›'; font-size: 1.125rem; line-height: 1; color: var(--ad-muted); }
  .links a:hover { text-decoration: underline; }
  .acc-list a { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 0.75rem; margin: 0 -0.625rem; padding: 0.5rem 0.625rem; border-radius: 12px; color: inherit; text-decoration: none; }
  .acc-list a:hover { background: var(--ad-fill); }
  .acc-list a[aria-current='true'] { background: var(--ad-fill); }
  .acc-list b { font-variant-numeric: tabular-nums; }
  .acc-list b small { font-size: 0.75rem; font-weight: 600; color: var(--ad-muted); }

  @media (max-width: 1200px) {
    .sum { grid-template-columns: minmax(0, 1fr); grid-template-areas: 'summary' 'tabs' 'rail'; }
    .rail { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .rail > :global(.bk-sandbox) { grid-column: 1 / -1; }
  }

  /* phone: app style — card first, balance, a pill to send, then activity and accounts */
  @media (max-width: 720px) {
    .sum { grid-template-areas: 'summary' 'tabs' 'rail'; gap: 1rem; }
    .sum-head { grid-template-columns: minmax(0, 1fr); padding: 1rem 1.25rem; }
    .sum-body { grid-template-columns: minmax(0, 1fr); }
    .spend { order: -1; padding: 1.25rem; background: none; }
    .spend :global(.bank-card) { max-width: 22rem; margin: 0 auto; width: 100%; }
    .spend-figs { grid-template-columns: 1fr 1fr; }
    .stmt { padding: 0 1.25rem 1.25rem; }
    .big { font-size: 2.25rem; margin-bottom: 0.75rem; }
    .lines { font-size: 0.875rem; }
    .m-acts { display: grid; gap: 0.75rem; margin-top: 1.25rem; }
    .m-more { display: flex; gap: 0.5rem; overflow-x: auto; scrollbar-width: none; margin: 0 -1.25rem; padding: 0 1.25rem; }
    .m-more::-webkit-scrollbar { display: none; }
    .m-more a { flex: 0 0 auto; padding: 0.5rem 1rem; border-radius: 999px; background: var(--ad-fill); color: var(--ad-text); font-size: 0.875rem; font-weight: 600; text-decoration: none; }
    .tabs { padding: 1.25rem; }
    .rows li { grid-template-columns: minmax(0, 1fr) auto; gap: 0.25rem 0.75rem; }
    .rows .d { grid-column: 1 / -1; font-size: 0.75rem; }
    .rail { grid-template-columns: minmax(0, 1fr); }
    .common { display: none; }
  }
</style>
