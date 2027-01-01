<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import { invalidateAll } from '$app/navigation';
  import { comma, date, l, t } from '$lib/i18n';
  import { payFor, post } from '$lib/post';
  import { gb } from '$lib/usage';
  import type { PageData } from '../../../routes/company/$types';

  /** The lines of a company: renew many at once, give one to somebody else, stop one that got lost. */
  type Company = NonNullable<PageData['company']>;
  type Line = Company['lines'][number];
  export let company: Company;
  export let plans: NonNullable<PageData['plans']>;
  export let topups: NonNullable<PageData['topups']>;
  export let cardPayments: boolean;
  /** Nothing can be ordered: the account is stopped or waits for the check. */
  export let shut = false;

  const dispatch = createEventDispatcher<{ order: void }>();
  let ticked: string[] = [];
  let planId = plans.find((p) => p.popular)?.id ?? plans[0]?.id ?? '';
  let query = '';
  let giving = '';
  let to = '';
  let toName = '';
  let busy = false;
  let error = '';

  const label = (s: Line) => (s.number ? `+${s.number}` : `…${s.iccid.slice(-6)}`);
  $: q = query.trim().toLowerCase();
  /** People first, then the spare lines, then what is blocked. */
  const place = (s: Line) => (s.status === 'blocked' ? 2 : s.person || s.place ? 0 : 1);
  $: sorted = [...company.lines].sort((a, b) => place(a) - place(b) || (a.person?.name || a.person?.email || a.place).localeCompare(b.person?.name || b.person?.email || b.place));
  $: shown = sorted.filter((s) => !q || [s.person?.name, s.person?.email, s.place, s.number, s.iccid, s.planName].some((x) => x?.toLowerCase().includes(q)));
  $: renewable = shown.filter((s) => s.status === 'active' && s.planKind === 'plan');
  $: ticked = ticked.filter((id) => company.lines.some((s) => s.id === id && s.status === 'active'));
  $: chosen = company.lines.filter((s) => ticked.includes(s.id));
  /** Extra data only goes on a plan that runs and has a limit. */
  $: extra = chosen.every((s) => !s.expired) ? topups.filter((p) => p.dataLimitMb <= 0 || chosen.every((s) => (s.limitMb ?? -1) > 0)) : [];
  $: if (![...plans, ...extra].some((p) => p.id === planId)) planId = plans[0]?.id ?? '';
  $: total = chosen.length * ([...plans, ...extra].find((p) => p.id === planId)?.priceCents ?? 0);
  $: all = renewable.length > 0 && renewable.every((s) => ticked.includes(s.id));

  async function act(body: unknown): Promise<{ order?: { id: string } } | null> {
    if (busy) return null;
    busy = true;
    const res = await post<{ order: { id: string } }>(`/api/telebey/companies/${company.business.id}/lines`, body);
    error = res.error;
    busy = false;
    if (error) return null;
    return res.body;
  }
  async function renew() {
    const done = await act({ action: 'renew', simIds: ticked, planId });
    if (!done?.order) return;
    if (cardPayments) error = await payFor(done.order.id);
    ticked = [];
    await invalidateAll();
  }
  async function block(s: Line): Promise<boolean> {
    if (!confirm($t('Block {line}? Data stops once the network has blocked the SIM. Only support can unblock it.', { line: s.person?.name || label(s) }))) return false;
    if (!(await act({ action: 'block', simId: s.id }))) return false;
    await invalidateAll();
    return true;
  }
  /** An eSIM can't leave the phone it is in, so somebody else gets a new line. */
  async function replace(s: Line) {
    if (!(await block(s))) return;
    giving = '';
    dispatch('order');
  }
  async function give(s: Line, email: string, name = '') {
    if (!(await act({ action: 'hand', simId: s.id, ...(email ? { email, name } : {}) }))) return;
    giving = '';
    await invalidateAll();
  }
  function start(s: Line) {
    giving = giving === s.id ? '' : s.id;
    to = '';
    toName = '';
  }
</script>

{#if company.lines.length > 8}
  <label class="field find"><span class="sr-only">{$t('Find a line')}</span><input class="input" type="search" placeholder={$t('Find a person or a number')} bind:value={query} /></label>
{/if}
{#if renewable.length > 1 && !shut}
  <label class="tick all"><input type="checkbox" checked={all} on:change={() => (ticked = all ? [] : renewable.map((s) => s.id))} />{$t('Choose all lines')}</label>
{/if}

<ul>
  {#each shown as s (s.id)}
    <li>
      <div class="line">
        {#if s.status === 'active' && s.planKind === 'plan' && !shut}
          <input class="box" type="checkbox" value={s.id} aria-label={$t('Renew the line of {name}', { name: s.person?.name || s.person?.email || label(s) })} bind:group={ticked} />
        {:else}<span class="box"></span>{/if}
        <div class="who">
          <strong>{#if s.place}{s.place}{:else if s.person}{s.person.name || s.person.email}{:else}{$t('Spare line')}{/if}</strong>
          <p class="fine">
            {#if s.person?.name}<bdi>{s.person.email}</bdi><br />{/if}
            {s.planName ? $t(s.planName) : $t('Telebey 5G')}{$comma}<bdi>{label(s)}</bdi>
          </p>
        </div>
        <div class="use">
          {#if s.status === 'blocked'}<b class="bad">{$t('Blocked')}</b>
          {:else if s.status !== 'active'}<b>{s.status === 'pending' ? $t('Switching on') : $t('Not switched on')}</b>
          {:else}
            <b class:bad={s.expired}>{#if s.expired}{$t('Ended on')} {$date(s.expiresAt ?? '')}{:else if s.expiresAt}{$t('Runs until')} {$date(s.expiresAt)}{:else}{$t('Active')}{/if}</b>
            {#if (s.limitMb ?? -1) > 0}<p class="fine">{$t('{used} of {total} GB used', { used: gb(s.usedMb), total: gb(s.limitMb ?? 0) })}</p>
            {:else}<p class="fine">{$t('{used} GB used', { used: gb(s.usedMb) })}</p>{/if}
          {/if}
        </div>
        <div class="do">
          {#if s.planKind === 'homenet'}<a class="btn btn--soft btn--small" href={$l('/homenet')}>{$t('Manage')}</a>
          {:else if s.status !== 'blocked'}<button type="button" class="btn btn--soft btn--small" aria-expanded={giving === s.id} disabled={busy} on:click={() => start(s)}>{$t('Give to somebody')}</button>{/if}
          {#if s.status !== 'blocked'}<button type="button" class="btn btn--soft btn--small stop" disabled={busy} on:click={() => block(s)}>{$t('Block')}</button>{/if}
        </div>
      </div>
      {#if giving === s.id && s.inPhone}
        <div class="give">
          <p>{$t('This eSIM is already in a phone, so it can’t go to somebody else. Block it and order a new line.')}</p>
          <div class="btn-row">
            <button type="button" class="btn btn--small" disabled={busy} on:click={() => replace(s)}>{$t('Block it and order a new one')}</button>
            <button type="button" class="btn btn--soft btn--small" on:click={() => (giving = '')}>{$t('Go back')}</button>
          </div>
        </div>
      {:else if giving === s.id}
        <form class="give" on:submit|preventDefault={() => give(s, to.trim(), toName.trim())}>
          {#if company.people.some((p) => p.email !== s.person?.email)}
            <div class="chips">
              {#each company.people.filter((p) => p.email !== s.person?.email).slice(0, 12) as p (p.email)}<button type="button" disabled={busy} on:click={() => give(s, p.email, p.name)}>{p.name || p.email}</button>{/each}
            </div>
          {/if}
          <div class="typed">
            <label class="field">{$t('Name')}<input class="input" autocomplete="off" maxlength="100" bind:value={toName} /></label>
            <label class="field">{$t('Email address')}<input class="input" type="email" autocomplete="off" required maxlength="200" bind:value={to} /></label>
          </div>
          <div class="btn-row">
            <button type="submit" class="btn btn--small" disabled={busy}>{$t('Give this line')}</button>
            {#if s.person}<button type="button" class="btn btn--soft btn--small" disabled={busy} on:click={() => give(s, '')}>{$t('Keep it as a spare')}</button>{/if}
            <button type="button" class="btn btn--soft btn--small" on:click={() => (giving = '')}>{$t('Go back')}</button>
          </div>
        </form>
      {/if}
    </li>
  {:else}
    <li class="muted">{$t('Nobody and nothing found.')}</li>
  {/each}
</ul>

{#if ticked.length > 0}
  <form class="renew" on:submit|preventDefault={renew}>
    <label class="field">{ticked.length === 1 ? $t('Renew 1 line with') : $t('Renew {n} lines with', { n: ticked.length })}
      <select class="input" bind:value={planId}>
        <optgroup label={$t('Renew with')}>{#each plans as p (p.id)}<option value={p.id}>{$t(p.name)}{$comma}{$t(p.dataLabel)}{$comma}{$t('{n} days', { n: p.validityDays })}{$comma}&lrm;${(p.priceCents / 100).toFixed(2)}</option>{/each}</optgroup>
        {#if extra.length > 0}<optgroup label={$t('Add to this plan')}>{#each extra as p (p.id)}<option value={p.id}>{$t(p.name)}{$comma}{$t(p.dataLabel)}{$comma}&lrm;${(p.priceCents / 100).toFixed(2)}</option>{/each}</optgroup>{/if}
      </select>
    </label>
    <button type="submit" class="btn" disabled={busy}>{cardPayments ? $t('Pay {total}', { total: `$${(total / 100).toFixed(2)}` }) : $t('Order for {total}', { total: `$${(total / 100).toFixed(2)}` })}</button>
  </form>
{/if}
{#if error}<p class="alert alert--err" role="alert">{error}</p>{/if}

<style>
  .find { margin-bottom: 1rem; }
  .tick { display: flex; align-items: center; gap: 0.75rem; padding-bottom: 0.9rem; color: var(--ink); font-weight: 600; cursor: pointer; }
  input[type='checkbox'] { flex: none; width: 1.3rem; height: 1.3rem; margin: 0; accent-color: var(--deep); cursor: pointer; }
  ul { margin: 0; padding: 0; list-style: none; }
  li { padding: 1rem 0; border-top: 1.5px solid var(--line); }
  .line { display: grid; grid-template-columns: 1.3rem minmax(0, 1.4fr) minmax(0, 1fr) auto; gap: 0.4rem 0.9rem; align-items: center; }
  .box { width: 1.3rem; }
  .who { min-width: 0; }
  strong { color: var(--ink); overflow-wrap: anywhere; }
  .use b { font-weight: 600; color: var(--ink); }
  .use .bad, .stop { color: var(--error); }
  .do { display: flex; gap: 0.4rem; justify-content: flex-end; }
  .give { display: grid; gap: 0.9rem; margin-top: 0.9rem; padding: 1rem; border-radius: var(--r-m); background: #f4f8fc; }
  .give .chips > button { background: #fff; }
  .typed { display: grid; grid-template-columns: 1fr 1.4fr; gap: 0.75rem; }
  .renew { position: sticky; bottom: 0.75rem; display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: end; margin-top: 0.75rem; padding: 1rem 1.1rem; border-radius: 20px; background: #fff; box-shadow: 0 18px 44px -18px rgb(16 32 58 / 0.4), 0 0 0 1px rgb(16 32 58 / 0.08); }
  .renew .field { flex: 1 1 13rem; min-width: 0; }
  .alert { margin-top: 1rem; }
  @media (max-width: 700px) {
    .line { grid-template-columns: 1.3rem minmax(0, 1fr); align-items: start; }
    .box { margin-top: 0.15rem; }
    .use, .do { grid-column: 2; }
    .do { justify-content: flex-start; margin-top: 0.4rem; }
    .typed { grid-template-columns: minmax(0, 1fr); }
    .renew { bottom: 5.5rem; }
  }
</style>
