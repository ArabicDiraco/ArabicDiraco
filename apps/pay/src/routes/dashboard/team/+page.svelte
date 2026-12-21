<script lang="ts">
  import { page } from '$app/stores';
  import { enhance } from '$app/forms';
  import type { ActionData, PageData } from './$types';
  import { amountText, ROLES } from '$lib/bank';
  import BankGate from '$lib/components/bank/BankGate.svelte';

  /** Team of a business account: who may use it and as what, and from which amount a payment needs a second person. */
  export let data: PageData;
  export let form: ActionData;

  $: active = $page.data.overview?.customer.status === 'active';
  $: business = $page.data.membership?.type === 'business';
  $: myRole = $page.data.membership?.role ?? 'viewer';
  $: me = $page.data.user?.email?.toLowerCase();
  $: canManage = myRole === 'owner' || myRole === 'admin';
  $: roles = Object.keys(ROLES).filter((r) => r !== 'owner' || myRole === 'owner');
  $: v = ((form as { values?: Record<string, string> } | null)?.values ?? {}) as Record<string, string>;
  $: fields = ((form as { fields?: Record<string, string> } | null)?.fields ?? {}) as Record<string, string>;
  let busy = false;
  let mode: 'on' | 'off' | null = null;
  $: if (mode === null) mode = data.threshold !== null ? 'on' : 'off';
  $: on = mode === 'on';
  const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]?.toUpperCase()).join('') || '?';
</script>

<svelte:head>
  <title>Team — Diraco Pay</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<div class="bk-page">
  <header class="bk-head rise">
    <div>
      <h1>Team</h1>
      <p>People who can use {$page.data.overview?.customer.displayName ?? 'this business'}’s account, and what each may do.</p>
    </div>
  </header>

  {#if !active || !business}
    <BankGate />
  {:else}
    {#if form && 'done' in form && form.done}<p class="alert alert--success" role="status">{form.done}</p>{/if}
    {#if form && 'message' in form && form.message && !Object.keys(fields).length}<p class="alert alert--error" role="alert">{form.message}</p>{/if}

    <div class="layout">
      <section class="bk-panel rise" style="--d: 60ms" aria-labelledby="mem-title">
        <h2 id="mem-title">People <span class="count">{data.members.length}</span></h2>
        <ul class="bk-list">
          {#each data.members as m}
            <li class="bk-row mem">
              <span class="avatar" aria-hidden="true">{initials(m.name || m.email)}</span>
              <span class="bk-what"><b>{m.name || m.email}{m.email.toLowerCase() === me ? ' (you)' : ''}</b><em>{m.email} · {ROLES[m.role] ?? m.role}</em></span>
              {#if canManage && m.email.toLowerCase() !== me && (m.role !== 'owner' || myRole === 'owner')}
                <span class="mem-acts">
                  <form method="POST" action="?/role" use:enhance>
                    <input type="hidden" name="id" value={m.id} />
                    <label class="sr-only" for="role-{m.id}">Role of {m.name || m.email}</label>
                    <select id="role-{m.id}" name="role" class="input input--sm" value={m.role} on:change={(e) => e.currentTarget.form?.requestSubmit()}>
                      {#each roles as r}<option value={r}>{r}</option>{/each}
                    </select>
                  </form>
                  <form method="POST" action="?/remove" use:enhance={({ cancel }) => { if (!confirm(`Remove ${m.name || m.email} from the team?`)) cancel(); }}>
                    <input type="hidden" name="id" value={m.id} /><input type="hidden" name="name" value={m.name || m.email} />
                    <button class="linkbtn">Remove</button>
                  </form>
                </span>
              {:else}
                <span class="role">{m.role}</span>
              {/if}
            </li>
          {/each}
        </ul>
      </section>

      <div class="side">
        {#if canManage}
          <section class="bk-panel rise" style="--d: 100ms" aria-labelledby="add-title">
            <h2 id="add-title">Add someone</h2>
            <form method="POST" action="?/add" use:enhance={() => { busy = true; return async ({ update }) => { busy = false; await update(); }; }}>
              <div class="field">
                <label for="email">Email address</label>
                <input id="email" name="email" type="email" class="input" class:is-invalid={fields.email} required value={v.email ?? ''} autocomplete="off" />
                {#if fields.email}<span class="error">{fields.email}</span>{:else}<span class="hint">They need to sign in to Diraco Pay once with this address first.</span>{/if}
              </div>
              <fieldset class="field roles">
                <legend class="label">Role</legend>
                {#each roles as r}
                  <label class="role-opt"><input type="radio" name="role" value={r} checked={(v.role ?? 'initiator') === r} /><span><b>{r}</b><em>{ROLES[r]}</em></span></label>
                {/each}
                {#if fields.role}<span class="error">{fields.role}</span>{/if}
              </fieldset>
              <button class="btn btn--block" disabled={busy}>{busy ? 'Adding…' : 'Add to team'}</button>
            </form>
          </section>
        {/if}

        <section class="bk-panel bk-panel--band rise" style="--d: 140ms" aria-labelledby="ap-title">
          <h2 id="ap-title">Second approval</h2>
          <p class="muted">Big payments wait until a second person (owner, admin or approver) approves them on Home.</p>
          {#if canManage}
            <form method="POST" action="?/threshold" use:enhance={() => async ({ update }) => update({ reset: false })}>
              <div class="chips" role="radiogroup" aria-label="Second approval">
                <label class="chip"><input type="radio" name="mode" value="on" bind:group={mode} /><span>On</span></label>
                <label class="chip"><input type="radio" name="mode" value="off" bind:group={mode} /><span>Off</span></label>
              </div>
              {#if on}
                <div class="field">
                  <label for="threshold">For payments from (AED)</label>
                  <input id="threshold" name="threshold" class="input" inputmode="decimal" required value={v.threshold ?? data.threshold ?? '10000.00'} />
                </div>
              {/if}
              <button class="btn btn--sm">Save</button>
            </form>
          {:else}
            <p><b>{data.threshold ? `From ${amountText(data.threshold, 'AED')} AED` : 'Off'}</b></p>
          {/if}
        </section>
      </div>
    </div>
  {/if}
</div>

<style>
  .layout { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 1.5rem; align-items: start; }
  .layout > *, .side > * { min-width: 0; }
  .side { display: grid; gap: 1.5rem; }
  .count { display: inline-grid; place-items: center; min-width: 1.5rem; height: 1.5rem; margin-left: 0.25rem; padding: 0 0.375rem; border-radius: 999px; background: var(--ad-fill); font-size: 0.75rem; vertical-align: 0.125rem; }
  .avatar { display: grid; place-items: center; width: 2.375rem; height: 2.375rem; border-radius: 50%; background: var(--ad-ink); color: #ffffff; font-size: 0.8125rem; font-weight: 700; }
  .mem-acts { display: flex; align-items: center; gap: 0.5rem; }
  .mem-acts form { display: contents; }
  .input--sm { min-height: 2.25rem; padding: 0.375rem 2rem 0.375rem 0.75rem; font-size: 0.875rem; text-transform: capitalize; }
  .role { font-size: 0.8125rem; font-weight: 600; text-transform: capitalize; color: var(--ad-muted); }
  .linkbtn { border: 0; background: none; padding: 0.25rem; font: inherit; font-size: 0.8125rem; color: var(--ad-muted); cursor: pointer; text-decoration: underline; }
  .roles { display: grid; gap: 0.5rem; margin: 0 0 1rem; padding: 0; border: 0; }
  .role-opt { display: flex; gap: 0.625rem; align-items: start; padding: 0.625rem 0.75rem; border-radius: 12px; background: var(--ad-fill); cursor: pointer; }
  .role-opt:has(input:checked) { background: var(--ad-ink); color: #ffffff; }
  .role-opt:has(input:checked) em { color: rgba(255, 255, 255, 0.75); }
  .role-opt input { margin-top: 0.25rem; accent-color: var(--ad-ink); }
  .role-opt span { display: grid; }
  .role-opt b { text-transform: capitalize; font-size: 0.875rem; }
  .role-opt em { font-style: normal; font-size: 0.8125rem; color: var(--ad-muted); }
  .muted { margin: 0 0 1rem; font-size: 0.875rem; color: var(--ad-muted); }
  form .chips { margin-bottom: 1rem; }
  /* on the grey band: white for what isn't chosen, so the chosen one still reads dark */
  .bk-panel--band .chip input:not(:checked) + span { background: #ffffff; }
  .bk-panel--band .input { background: #ffffff; }

  @media (max-width: 960px) {
    .layout { grid-template-columns: minmax(0, 1fr); }
  }
  @media (max-width: 640px) {
    .mem { grid-template-columns: auto minmax(0, 1fr); }
    .mem-acts, .role { grid-column: 2; }
  }
</style>
