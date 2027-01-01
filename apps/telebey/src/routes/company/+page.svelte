<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { goto, invalidateAll } from '$app/navigation';
  import { page } from '$app/stores';
  import AccountShell from '$lib/components/AccountShell.svelte';
  import CompanyForm from '$lib/components/company/CompanyForm.svelte';
  import OrderLines from '$lib/components/company/OrderLines.svelte';
  import People from '$lib/components/company/People.svelte';
  import TeamLines from '$lib/components/company/TeamLines.svelte';
  import { keptTeam } from '$lib/components/company/team';
  import MarketNote from '$lib/components/MarketNote.svelte';
  import { comma, date, l, t } from '$lib/i18n';
  import { ORDER_STATUS } from '$lib/orderStatus';
  import { payFor, post } from '$lib/post';
  import type { PageData } from './$types';

  export let data: PageData;

  let ordering = false;
  let editing = false;
  let busy = '';
  let error = '';

  $: c = data.company;
  $: b = c?.business;
  $: shut = b?.state !== 'approved';
  $: room = c ? Math.max(0, c.max - c.used) : 0;
  $: tax = c?.checks.some((x) => x.what === 'tax');

  onMount(() => {
    ordering = !!c && !shut && (c.lines.length === 0 || $page.url.searchParams.has('order') || Object.keys(keptTeam()).length > 0);
    // A payment is usually in at once. When it isn't, this page keeps looking for two minutes.
    let left = 30;
    let timer: ReturnType<typeof setTimeout>;
    const again = async () => {
      if (!data.company?.orders.some((o) => o.paying) || left-- <= 0) return;
      await invalidateAll().catch(() => {});
      timer = setTimeout(again, 4000);
    };
    timer = setTimeout(again, 4000);
    return () => clearTimeout(timer);
  });

  async function openOrder() {
    ordering = true;
    await tick();
    document.getElementById('order')?.scrollIntoView();
  }
  async function pay(id: string) {
    busy = id;
    error = await payFor(id);
    busy = '';
  }
  async function cancel(id: string) {
    if (!confirm($t('Cancel this order?'))) return;
    busy = id;
    error = (await post(`/api/telebey/orders/${id}/cancel`)).error;
    if (!error) await invalidateAll();
    busy = '';
  }
  async function close() {
    if (!b || !confirm($t('Close the account of {company}? Its bills stay under Bills.', { company: b.name }))) return;
    busy = 'close';
    error = (await post(`/api/telebey/companies/${b.id}`, {}, 'DELETE')).error;
    if (!error) await goto($l('/account'), { invalidateAll: true });
    busy = '';
  }
</script>

<svelte:head><title>{$t('Your company | Telebey')}</title><meta name="robots" content="noindex" /></svelte:head>

{#if !data.user}
  <div class="tb-container message">
    <img src="/stickers/paid.svg" alt="" />
    <h1>{$t('Your company')}</h1>
    <p>{$t('Sign in to order and manage the lines of your team.')}</p>
    <div class="btn-row"><a href={$l('/login?next=/company')} class="btn">{$t('Sign in')}</a><a href={$l('/business')} class="btn btn--soft">{$t('Telebey for business')}</a></div>
  </div>
{:else if !c || !b}
  <AccountShell user={data.user}>
    <section class="panel message">
      <img src="/stickers/paid.svg" alt="" />
      <h2>{$t('You don’t manage a company')}</h2>
      <p>{data.lineFrom.length > 0 ? $t('{company} gave you a line. You find it under Lines and data.', { company: data.lineFrom.join($comma) }) : $t('Open an account for your company, and order and pay the lines of your whole team here.')}</p>
      <div class="btn-row">
        {#if data.lineFrom.length > 0}<a class="btn" href={$l('/manage-data')}>{$t('Lines and data')}</a>{/if}
        <a class="btn" class:btn--soft={data.lineFrom.length > 0} href={$l('/business#open')}>{$t('Open a company account')}</a>
      </div>
    </section>
  </AccountShell>
{:else}
  <AccountShell user={data.user}>
    <section class="panel">
      <div class="panel-head">
        <h2>{b.name}</h2>
        {#if data.companies.length > 1}
          <select class="input pick" aria-label={$t('Company')} value={b.id} on:change={(e) => goto($l(`/company?id=${e.currentTarget.value}`))}>{#each data.companies as x (x.id)}<option value={x.id}>{x.name}</option>{/each}</select>
        {/if}
      </div>
      {#if b.state === 'check'}
        <p class="say">{$t('A company with this licence number is here already, so a person looks at yours first. You don’t have to do anything, you hear from us.')}</p>
      {:else if b.state === 'refused'}
        <p class="say">{$t('We can’t open an account for this company. Is that not right? Send us a message.')}</p>
      {:else if b.state === 'stopped'}
        <p class="say">{$t('This account is stopped. The lines you have keep working until they end, but you can’t order or renew. Send us a message to find out why.')}</p>
      {:else}
        <p class="say">{c.lines.length === 0 && c.orders.length === 0 ? $t('We checked your company, and your account is open.') : ''} {$t('You use {used} of the {max} lines you can have.', { used: c.used, max: c.max })}</p>
        <div class="meter" role="meter" aria-label={$t('Lines in use')} aria-valuemin="0" aria-valuemax={c.max} aria-valuenow={Math.min(c.used, c.max)}><span style="width:{Math.min(100, Math.round((c.used / Math.max(1, c.max)) * 100))}%"></span></div>
        {#if c.few}<p class="fine">{$t('Do you need more lines? Send us a message, and we look at your company ourselves.')} <a class="link" href={$l('/business#message')}>{$t('Send us a message')}</a></p>{/if}
      {/if}
      {#if data.justPaid && data.justPaid !== 'cancelled'}<p class="alert alert--ok" role="status">{data.justPaid === 'processing' ? $t('Thanks. Your payment can take a minute to show here.') : $t('Thanks. Your payment is in.')}</p>{/if}
      <div class="btn-row">
        {#if !shut}
          {#if !ordering && data.market.open && data.plans?.length}<button type="button" class="btn btn--small" on:click={openOrder}>{$t('Order lines')}</button>{/if}
          <a class="btn btn--soft btn--small" href={$l('/homenet')}>{c.homes > 0 ? $t('Office internet') : $t('Internet for your office')}</a>
        {:else}<a class="btn btn--small" href={$l(`/mail?subject=${encodeURIComponent(b.name)}`)}>{$t('Message support')}</a>{/if}
      </div>
    </section>

    {#if ordering && !shut && data.plans?.length}
      <section class="panel" id="order">
        <div class="panel-head"><h2>{$t('Order lines')}</h2>{#if c.lines.length > 0}<button type="button" class="btn btn--soft btn--small" on:click={() => (ordering = false)}>{$t('Not now')}</button>{/if}</div>
        <MarketNote />
        {#if data.market.open && data.offer && data.lastAddress}
          <OrderLines id={b.id} {room} plans={data.plans} people={c.people} offer={data.offer} delivery={data.delivery ?? null} countries={data.countries ?? []} lastAddress={data.lastAddress} cardPayments={!!data.cardPayments} on:ordered={() => { ordering = false; void invalidateAll(); }} />
        {/if}
      </section>
    {/if}

    {#if c.lines.length > 0}
      <section class="panel">
        <div class="panel-head"><h2>{$t('Lines')}</h2></div>
        <TeamLines company={c} plans={data.plans ?? []} topups={data.topups ?? []} cardPayments={!!data.cardPayments} {shut} on:order={openOrder} />
      </section>
    {/if}

    {#if c.orders.length > 0}
      <section class="panel" id="orders">
        <div class="panel-head"><h2>{$t('Orders')}</h2></div>
        {#if error}<p class="alert alert--err" role="alert">{error}</p>{/if}
        <div class="rows">
          {#each c.orders as o (o.id)}
            <article>
              <div class="row">
                <strong>{o.items.map((i) => (i.quantity > 1 ? `${i.quantity} × ${$t(i.name)}` : $t(i.name))).join($comma)}</strong>
                <strong><bdi>${(o.totalCents / 100).toFixed(2)}</bdi></strong>
              </div>
              <p class="fine">{$date(o.createdAt)}{$comma}{o.paying ? $t('Your bank is still busy with the payment') : $t(ORDER_STATUS[o.status])}{#if o.by}{$comma}{o.by}{/if}</p>
              {#if o.tracking}<p class="fine">{$t('Track it with')} <bdi>{o.tracking}</bdi></p>{/if}
              {#if o.refundedCents > 0}<p class="fine">{$t('Paid back')} <bdi>${(o.refundedCents / 100).toFixed(2)}</bdi></p>{/if}
              <div class="btn-row">
                {#if o.status === 'processing' && !o.paying}
                  {#if data.cardPayments}<button type="button" class="btn btn--small" disabled={busy === o.id} on:click={() => pay(o.id)}>{$t('Pay by card')}</button>{/if}
                  <button type="button" class="btn btn--soft btn--small" disabled={busy === o.id} on:click={() => cancel(o.id)}>{$t('Cancel order')}</button>
                {:else if o.status === 'paid' || o.status === 'fulfilled' || o.refundedCents > 0}
                  <a class="link" href={$l(`/billing/${o.id}`)}>{$t('Invoice')}</a>
                {/if}
              </div>
            </article>
          {/each}
        </div>
      </section>
    {/if}

    <section class="panel">
      <div class="panel-head"><h2>{$t('People')}</h2></div>
      <People company={c} {shut} />
      <p class="fine note">{$t('You see how much data a line used and when it ends. You don’t see where somebody was, or what they did online.')}</p>
    </section>

    <section class="panel">
      <div class="panel-head"><h2>{$t('About the company')}</h2>{#if c.role === 'owner' && !editing}<button type="button" class="btn btn--soft btn--small" on:click={() => (editing = true)}>{$t('Change')}</button>{/if}</div>
      {#if editing}
        <CompanyForm company={b} countries={[b.country]} on:done={async () => { await invalidateAll(); editing = false; }} />
        <p class="note"><button type="button" class="link" on:click={() => (editing = false)}>{$t('Go back')}</button></p>
      {:else}
        <dl>
          <div><dt>{$t('Trade licence number')}</dt><dd><bdi>{b.registration}</bdi></dd></div>
          {#if b.tax}<div><dt>{$t('Tax number')}</dt><dd><bdi>{b.tax}</bdi></dd></div>{/if}
          <div><dt>{$t('Address')}</dt><dd>{b.address}{$comma}{$t(b.city)}</dd></div>
        </dl>
        {#if !shut}<p class="fine note">{tax ? $t('We looked at whether the licence number and tax number can be right, and whether your company isn’t here already.') : $t('We looked at whether the licence number can be right, and whether your company isn’t here already.')} {$t('We can’t look in the government’s register.')}</p>{/if}
        {#if c.role === 'owner' && c.used === 0}<p class="note"><button type="button" class="link" disabled={busy === 'close'} on:click={close}>{$t('Close this account')}</button></p>{/if}
      {/if}
    </section>
  </AccountShell>
{/if}

<style>
  h2 { overflow-wrap: anywhere; }
  .pick { width: auto; max-width: 100%; min-height: 2.6rem; padding-block: 0.3rem; }
  .say { max-width: 44rem; font-size: 1.1rem; color: var(--ink); }
  .meter { margin-top: 0.8rem; height: 16px; border-radius: 4px; background: var(--pale); overflow: hidden; }
  .meter span { display: block; height: 100%; background: var(--ink); }
  .meter + .fine { margin-top: 0.6rem; }
  .panel > .btn-row { margin-top: 1.2rem; }
  .panel > .alert { margin-top: 1rem; }
  article .btn-row:not(:empty) { margin-top: 0.7rem; }
  dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); gap: 0.7rem 1.5rem; margin: 0; }
  dt { font-size: 0.94rem; color: var(--muted); }
  dd { margin: 0; font-weight: 600; color: var(--ink); overflow-wrap: anywhere; }
  .note { margin-top: 1rem; }
  .note .link { padding: 0; border: 0; background: none; }
</style>
