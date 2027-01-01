<script lang="ts">
  import { invalidateAll } from '$app/navigation';
  import { comma, t, tx } from '$lib/i18n';
  import { post } from '$lib/post';
  import type { PageData } from '../../../routes/company/$types';

  /** Who has a line from this company, and who may order for it. */
  type Company = NonNullable<PageData['company']>;
  export let company: Company;
  export let shut = false;

  const ROLES = { owner: tx('Owner'), manager: tx('Manager'), member: tx('Team member') };
  let email = '';
  let name = '';
  let role: 'member' | 'manager' = 'member';
  let adding = false;
  let leaving = '';
  let busy = false;
  let error = '';

  $: owner = company.role === 'owner';

  async function send(body: Record<string, string>): Promise<boolean> {
    if (busy) return false;
    busy = true;
    const res = await post(`/api/telebey/companies/${company.business.id}/people`, body);
    error = res.error;
    if (!error) await invalidateAll();
    busy = false;
    return !error;
  }
  async function add() {
    if (!(await send({ action: 'add', email: email.trim(), name: name.trim(), role }))) return;
    email = '';
    name = '';
    role = 'member';
    adding = false;
  }
  async function change(person: Company['people'][number], select: HTMLSelectElement) {
    const next = select.value as keyof typeof ROLES;
    const ok = !(person.me && next !== 'owner') || confirm($t('Then you’re no longer the owner of this company. Go on?'));
    if (!ok || !(await send({ action: 'change', email: person.email, role: next }))) select.value = person.role;
  }
  async function remove(person: Company['people'][number], lines: 'keep' | 'block') {
    if (await send({ action: 'remove', email: person.email, lines })) leaving = '';
  }
</script>

<div class="rows">
  {#each company.people as p (p.email)}
    <div>
      <div class="person">
        <div class="who">
          <strong>{p.name || p.email}</strong>
          <p class="fine">{#if p.name}<bdi>{p.email}</bdi><br />{/if}{p.lines === 0 ? $t('No line') : $t('{n} lines', { n: p.lines })}{#if !p.joined}{$comma}{$t('hasn’t signed in yet')}{/if}</p>
        </div>
        <div class="do">
          {#if owner}
            <select class="input" aria-label={$t('What can {name} do?', { name: p.name || p.email })} value={p.role} disabled={busy} on:change={(e) => change(p, e.currentTarget)}>
              {#each Object.entries(ROLES) as [value, text] (value)}<option {value}>{$t(text)}</option>{/each}
            </select>
          {:else}<span>{$t(ROLES[p.role])}</span>{/if}
          {#if !p.me && (owner || p.role === 'member')}<button type="button" class="btn btn--soft btn--small" disabled={busy} on:click={() => (p.lines > 0 ? (leaving = leaving === p.email ? '' : p.email) : remove(p, 'keep'))}>{$t('Remove')}</button>{/if}
        </div>
      </div>
      {#if leaving === p.email}
        <div class="leaving">
          <p>{p.lines === 1 ? $t('What happens with their line?') : $t('What happens with their {n} lines?', { n: p.lines })}</p>
          <div class="btn-row">
            <button type="button" class="btn btn--small" disabled={busy} on:click={() => remove(p, 'keep')}>{p.free > 0 ? $t('Keep it as a spare') : $t('Let it run until it ends')}</button>
            <button type="button" class="btn btn--soft btn--small stop" disabled={busy} on:click={() => remove(p, 'block')}>{$t('Block')}</button>
            <button type="button" class="btn btn--soft btn--small" on:click={() => (leaving = '')}>{$t('Go back')}</button>
          </div>
        </div>
      {/if}
    </div>
  {/each}
</div>

{#if adding}
  <form class="add" on:submit|preventDefault={add}>
    <label class="field">{$t('Name')}<input class="input" autocomplete="off" maxlength="100" bind:value={name} /></label>
    <label class="field">{$t('Email address')}<input class="input" type="email" autocomplete="off" required maxlength="200" bind:value={email} /></label>
    {#if owner}
      <label class="field wide">{$t('What can they do?')}
        <select class="input" bind:value={role}><option value="member">{$t('Have a line')}</option><option value="manager">{$t('Order, renew and block lines for the company')}</option></select>
      </label>
    {/if}
    <div class="btn-row wide">
      <button type="submit" class="btn btn--small" disabled={busy}>{$t('Add')}</button>
      <button type="button" class="btn btn--soft btn--small" on:click={() => (adding = false)}>{$t('Go back')}</button>
    </div>
  </form>
{:else if !shut}
  <button type="button" class="btn btn--soft btn--small more" on:click={() => (adding = true)}>{$t('Add somebody')}</button>
{/if}
{#if error}<p class="alert alert--err" role="alert">{error}</p>{/if}

<style>
  .person { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.6rem 1rem; }
  .who { min-width: 0; flex: 1 1 13rem; }
  strong { color: var(--ink); overflow-wrap: anywhere; }
  .do { display: flex; align-items: center; gap: 0.5rem; }
  .do .input { width: auto; min-height: 2.6rem; padding-block: 0.3rem; }
  .leaving { display: grid; gap: 0.7rem; margin-top: 0.9rem; padding: 1rem; border-radius: var(--r-m); background: #f4f8fc; color: var(--ink); }
  .stop { color: var(--error); }
  .add { display: grid; grid-template-columns: 1fr 1.4fr; gap: 0.9rem; margin-top: 1.25rem; padding-top: 1.25rem; border-top: 1.5px solid var(--line); }
  .wide { grid-column: 1 / -1; }
  .more, .alert { margin-top: 1.1rem; }
  @media (max-width: 560px) { .add { grid-template-columns: minmax(0, 1fr); } }
</style>
