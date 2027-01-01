<script lang="ts">
  import { comma, date, l, t } from '$lib/i18n';
  import { goto, invalidateAll } from '$app/navigation';
  import AccountShell from '$lib/components/AccountShell.svelte';
  import EsimDetails from '$lib/components/EsimDetails.svelte';
  import LineUsage from '$lib/components/LineUsage.svelte';
  import UsageHistory from '$lib/components/UsageHistory.svelte';
  import { LINE_STATUS } from '$lib/orderStatus';
  import type { PageData } from './$types';

  export let data: PageData;
  type Line = PageData['sims'][number];

  /** A line at home goes on with a HomeNet package, a line in a phone with a plan. */
  function renewals(s: Line) {
    return s.place ? data.homenet : data.plans;
  }
  let chosen: Record<string, string> = Object.fromEntries(
    data.sims.map((s) => [s.id, renewals(s).find((p) => p.id === s.planId)?.id ?? renewals(s)[0]?.id ?? ''])
  );
  let busy = false;
  let error = '';
  let naming = '';
  let name = '';

  $: label = (s: Line) => s.nickname || s.place || (s.msisdn ? `+${s.msisdn}` : s.planName ? $t(s.planName) : $t('Telebey 5G'));
  const topupsFor = (s: Line) => (s.expired || s.place ? [] : data.topups.filter((p) => p.dataLimitMb <= 0 || (s.planDataLimitMb ?? -1) > 0));
  const canRemove = (s: Line) => s.status === 'blocked' || s.expired;
  /** Their company pays, so they ask instead of order. */
  const askFirst = (s: Line) => !!s.payer && !s.payer.mine;
  let asked: string[] = [];

  async function post(url: string, body: unknown): Promise<boolean> {
    if (busy) return false;
    busy = true;
    error = '';
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      if (!res.ok) error = $t((await res.json()).error);
      return res.ok;
    } catch {
      error = $t('We couldn’t reach Telebey. Check your connection and try again.');
      return false;
    } finally {
      busy = false;
    }
  }

  async function renew(simId: string) {
    if (await post('/api/telebey/plans/buy', { simId, planId: chosen[simId] })) await goto($l('/order-history'));
  }
  async function rename(simId: string) {
    if (!(await post('/api/telebey/sims/rename', { simId, name }))) return;
    naming = '';
    await invalidateAll();
  }
  async function remove(simId: string) {
    if (!confirm($t('Remove this line from your account? An eSIM stays on your phone until you delete it there.'))) return;
    if (await post('/api/telebey/sims/remove', { simId })) await invalidateAll();
  }
  async function block(s: Line) {
    if (!confirm($t('Block {line}? Data stops once the network has blocked the SIM. Only support can unblock it.', { line: label(s) }))) return;
    if (await post('/api/telebey/sims/block', { simId: s.id })) await invalidateAll();
  }
  async function ask(simId: string) {
    if (await post('/api/telebey/sims/ask', { simId })) asked = [...asked, simId];
  }
  async function refresh() {
    if (await post('/api/telebey/sims/refresh', {})) await invalidateAll();
  }
</script>

<svelte:head><title>{$t('Lines and data | Telebey')}</title><meta name="robots" content="noindex" /></svelte:head>

{#if data.user}
  <AccountShell user={data.user}>
    <div class="panel">
      <div class="panel-head">
        <h2>{$t('Lines and data')}</h2>
        <div class="btn-row">
          {#if data.everyMinutes && data.sims.length > 0}<button type="button" class="btn btn--soft btn--small" disabled={busy} on:click={refresh}>{$t('Check now')}</button>{/if}
          <a href={$l('/plans')} class="btn btn--small">{$t('Add a line')}</a>
        </div>
      </div>
      {#if error}<p class="alert alert--err" role="alert">{error}</p>{/if}

      {#if data.sims.length === 0}
        <p class="muted">{$t('You have no lines yet. Choose a plan and your SIM shows here.')}</p>
      {:else}
        <div class="rows">
          {#each data.sims as sim (sim.id)}
            <article>
              <div class="row">
                {#if naming === sim.id}
                  <form class="name" on:submit|preventDefault={() => rename(sim.id)}>
                    <!-- svelte-ignore a11y-autofocus -->
                    <input class="input" maxlength="30" autofocus aria-label={$t('Name for this line')} placeholder={$t('For example Work or Travel')} bind:value={name} />
                    <button type="submit" class="btn btn--small" disabled={busy}>{$t('Save')}</button>
                    <button type="button" class="btn btn--soft btn--small" on:click={() => (naming = '')}>{$t('Go back')}</button>
                  </form>
                {:else}
                  <h3><bdi>{label(sim)}</bdi> <button type="button" class="link" on:click={() => { naming = sim.id; name = sim.nickname; }}>{$t('Rename')}</button></h3>
                {/if}
                <span class="status" class:status--ok={sim.status === 'active' && !sim.expired} class:status--bad={sim.status === 'blocked' || sim.expired}>
                  {sim.expired ? $t('Ended') : $t(LINE_STATUS[sim.status])}
                </span>
              </div>

              {#if sim.status === 'active' && !sim.expired}
                <div class="use"><LineUsage {sim} /></div>
              {:else if sim.expired && sim.expiresAt}
                <p>{$t('Ended on')} {$date(sim.expiresAt)}</p>
              {/if}

              {#if sim.payer}<p class="payer">{$t('{company} pays for this line.', { company: sim.payer.name })}{#if sim.payer.mine}{' '}<a class="link" href={$l(`/company?id=${sim.businessId}`)}>{$t('Open my company')}</a>{/if}</p>{/if}

              {#if sim.status === 'active' && askFirst(sim)}
                {#if asked.includes(sim.id)}<p class="alert alert--ok" role="status">{$t('We told them. You hear from us when the line is renewed.')}</p>
                {:else}<button type="button" class="btn btn--small" disabled={busy} on:click={() => ask(sim.id)}>{$t('Ask for more data')}</button>{/if}
              {:else if sim.status === 'active' && renewals(sim).length > 0}
                <form class="more" on:submit|preventDefault={() => renew(sim.id)}>
                  <label class="field">{topupsFor(sim).length > 0 ? $t('Renew or top up') : $t('Renew')}
                    <select class="input" bind:value={chosen[sim.id]}>
                      <optgroup label={$t('Renew with')}>
                        {#each renewals(sim) as p (p.id)}<option value={p.id}>{$t(p.name)}{$comma}{$t(p.dataLabel)}{$comma}{$t('{n} days', { n: p.validityDays })}{$comma}&lrm;${(p.priceCents / 100).toFixed(2)}</option>{/each}
                      </optgroup>
                      {#if topupsFor(sim).length > 0}
                        <optgroup label={$t('Add to this plan')}>
                          {#each topupsFor(sim) as p (p.id)}<option value={p.id}>{$t(p.name)}{$comma}{$t(p.dataLabel)}{p.validityDays > 0 ? $comma + $t('{n} days', { n: p.validityDays }) : ''}{$comma}&lrm;${(p.priceCents / 100).toFixed(2)}</option>{/each}
                        </optgroup>
                      {/if}
                    </select>
                  </label>
                  <button type="submit" class="btn" disabled={busy}>{$t('Order')}</button>
                </form>
              {:else if sim.status === 'assigned'}
                <a class="btn btn--small" href={$l('/activate')}>{$t('Switch on your SIM')}</a>
              {/if}

              <details>
                <summary>{sim.simType === 'esim' ? $t('eSIM details') : $t('SIM details')}</summary>
                <dl>
                  <div><dt>{$t('Plan')}</dt><dd>{sim.planName ? $t(sim.planName) : $t('Telebey 5G')}</dd></div>
                  <div><dt>{$t('SIM number')}</dt><dd><bdi>{sim.iccid}</bdi></dd></div>
                  {#if sim.msisdn}<div><dt>{$t('Phone number')}</dt><dd><bdi>+{sim.msisdn}</bdi></dd></div>{/if}
                  {#if sim.apn}<div><dt>APN</dt><dd><bdi>{sim.apn}</bdi></dd></div>{/if}
                </dl>
                {#if sim.countries.length > 0}
                  <h4>{$t('Works in')}</h4>
                  <ul>{#each sim.countries as c}<li>{$t(c)}{#if data.networks[c]?.length}<span class="fine"> <bdi>{data.networks[c].join(', ')}</bdi></span>{/if}</li>{/each}</ul>
                {/if}
                {#if sim.qr && sim.status !== 'blocked'}
                  <EsimDetails code={sim.activationCode} qr={sim.qr} />
                  <p><a class="link" href={$l('/esim')}>{$t('How to add it to your phone')}</a></p>
                {/if}
                {#if canRemove(sim)}<button type="button" class="btn btn--soft btn--small" disabled={busy} on:click={() => remove(sim.id)}>{$t('Remove from my account')}</button>{/if}
                {#if sim.status === 'blocked'}
                  <p class="fine">{$t('This SIM is blocked. Message support to unblock it or get a new one.')}</p>
                {:else if !sim.expired}
                  <button type="button" class="btn btn--soft btn--small stop" disabled={busy} on:click={() => block(sim)}>{$t('Block this SIM')}</button>
                {/if}
              </details>
            </article>
          {/each}
        </div>
      {/if}
    </div>

    {#if data.sims.length > 0}
      <section class="panel" id="history">
        <div class="panel-head"><h2>{$t('Data use')}</h2></div>
        <UsageHistory items={data.history} lines={data.sims.map((s) => ({ id: s.id, label: label(s) }))} everyMinutes={data.everyMinutes} />
      </section>
    {/if}
  </AccountShell>
{:else}
  <div class="tb-container message">
    <img src="/stickers/full-bars.svg" alt="" />
    <h1>{$t('Lines and data')}</h1>
    <p>{$t('Sign in to see your lines and how much data each one has used.')}</p>
    <a href={$l('/login?next=/manage-data')} class="btn">{$t('Sign in')}</a>
  </div>
{/if}

<style>
  .stop { color: var(--error); }
  h3 { font-size: 1.25rem; overflow-wrap: anywhere; }
  h3 .link { padding: 0; border: 0; background: none; font-size: 0.94rem; margin-inline-start: 0.4rem; }
  h4 { margin: 1rem 0 0.3rem; }
  .use { margin-top: 0.8rem; }
  .more { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: end; margin-top: 1.25rem; }
  .more .field { flex: 1 1 14rem; max-width: 26rem; min-width: 0; }
  .more .input { width: 100%; }
  .name { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .name .input { width: 14rem; max-width: 100%; min-height: 2.6rem; }
  article > .btn { margin-top: 0.8rem; }
  article > p { margin-top: 0.5rem; }
  details { margin-top: 1.1rem; }
  summary { font-weight: 700; color: var(--deep); cursor: pointer; }
  dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); gap: 0.7rem 1.5rem; margin: 0.8rem 0 0; }
  dt { font-size: 0.94rem; color: var(--muted); }
  dd { margin: 0; font-weight: 600; color: var(--ink); overflow-wrap: anywhere; }
  ul { margin: 0; padding: 0; list-style: none; columns: 14rem; }
  details p, details .btn { margin-top: 0.9rem; }
</style>
