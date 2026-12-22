<script lang="ts">
  import AccountShell from '$lib/components/AccountShell.svelte';
  import type { PageData } from './$types';

  export let data: PageData;

  let iccid = '';
  let imsi = '';
  let planId = data.plans[0]?.id ?? 'plan-starter';
  let error = '';
  let success = '';
  let provisionedDetail = '';
  let loading = false;

  async function handleActivate() {
    error = '';
    success = '';
    provisionedDetail = '';

    if (!data.user) {
      error = 'Sign in first so Telebey can attach this eSIM to your account.';
      return;
    }

    const cleanIccid = iccid.replace(/\s+/g, '');
    const cleanImsi = imsi.replace(/\s+/g, '');

    if (cleanIccid.length < 19 || cleanIccid.length > 20 || !/^\d+$/.test(cleanIccid)) {
      error = 'ICCID must be 19 or 20 digits.';
      return;
    }
    if (cleanImsi.length !== 15 || !/^\d+$/.test(cleanImsi)) {
      error = 'IMSI must be exactly 15 digits.';
      return;
    }

    loading = true;
    try {
      const res = await fetch('/api/telebey/sims/activate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ iccid: cleanIccid, imsi: cleanImsi, planId })
      });
      const body = await res.json();
      if (!res.ok) {
        error = body?.error || 'Could not activate eSIM.';
      } else {
        success = `eSIM ${cleanIccid} is now active on ${data.user.displayName}'s Telebey account and provisioned in the Open5GS 5G core.`;
        provisionedDetail = `IMSI ${body.subscriber?.imsi ?? cleanImsi} · APN ${body.subscriber?.apn ?? 'internet'} · 5QI ${body.subscriber?.qosIndex ?? 9}`;
        iccid = '';
        imsi = '';
      }
    } catch {
      error = 'Network error contacting Telebey ApiGate.';
    } finally {
      loading = false;
    }
  }
</script>

<svelte:head>
  <title>Activate Your eSIM | Telebey</title>
</svelte:head>

{#if data.user}
  <AccountShell user={data.user}>
    <div class="dash-card">
      <h2>Activate Your eSIM</h2>
      <p class="act-lead">
        Enter the ICCID and IMSI from your Telebey eSIM to provision the line directly on our Open5GS 5G core network.
      </p>

      <form class="act-form-inner" on:submit|preventDefault={handleActivate}>
        {#if error}
          <div class="alert alert--err">{error}</div>
        {/if}
        {#if success}
          <div class="alert alert--ok">
            <div>{success}</div>
            {#if provisionedDetail}
              <div class="alert-meta">{provisionedDetail}</div>
            {/if}
          </div>
        {/if}

        <div class="field">
          <label for="iccid">ICCID (19–20 digits)</label>
          <input id="iccid" type="text" bind:value={iccid} placeholder="e.g. 89101234567890123456" />
        </div>

        <div class="field">
          <label for="imsi">IMSI (15 digits)</label>
          <input id="imsi" type="text" bind:value={imsi} placeholder="e.g. 310260000000001" />
        </div>

        {#if data.plans.length > 0}
          <div class="field">
            <label for="plan">Mobile Plan</label>
            <select id="plan" bind:value={planId}>
              {#each data.plans as p (p.id)}
                <option value={p.id}>{p.name} — ${(p.priceCents / 100).toFixed(0)}/mo ({p.dataLabel})</option>
              {/each}
            </select>
          </div>
        {/if}

        <button type="submit" class="act-btn" disabled={loading}>
          {loading ? 'Provisioning on 5G Core...' : 'Activate Now'}
        </button>
      </form>
    </div>
  </AccountShell>
{:else}
  <section class="act-wrap">
    <div class="tb-container act-box">
      <h1>Activate Your eSIM</h1>
      <p class="act-lead">
        Keep the phone you already have. Enter the ICCID and IMSI from your Telebey eSIM to provision the line directly
        on our 5G core network.
      </p>

      <form class="ad-card act-form" on:submit|preventDefault={handleActivate}>
        {#if error}
          <div class="alert alert--err">{error}</div>
        {/if}
        <div class="field">
          <label for="iccid-g">ICCID (19–20 digits)</label>
          <input id="iccid-g" type="text" bind:value={iccid} placeholder="e.g. 89101234567890123456" />
        </div>
        <div class="field">
          <label for="imsi-g">IMSI (15 digits)</label>
          <input id="imsi-g" type="text" bind:value={imsi} placeholder="e.g. 310260000000001" />
        </div>
        <button type="submit" class="act-btn" disabled={loading}>Activate Now</button>
        <p class="act-signin">
          <a href="/login?next=/activate">Sign in with AUTHENTIC</a> to attach this eSIM to your account.
        </p>
      </form>
    </div>
  </section>
{/if}

<style>
  .dash-card { background: #ffffff; border: 1px solid #e2e5e9; border-radius: 16px; padding: 1.75rem; box-shadow: 0 2px 6px rgba(16, 18, 24, 0.03); }
  .dash-card h2 { font-size: 1.35rem; margin: 0 0 0.5rem; }
  .act-wrap { padding: 4.5rem 0 5.5rem; }
  .act-box { max-width: 620px; text-align: center; }
  h1 { font-size: clamp(2rem, 4vw, 2.6rem); margin-bottom: 0.9rem; }
  .act-lead { margin: 0 0 1.5rem; color: var(--ad-muted); font-size: 0.96rem; line-height: 1.6; }
  .act-form { padding: 2rem; text-align: left; display: grid; gap: 1.25rem; }
  .act-form-inner { display: grid; gap: 1.15rem; }
  .field label { display: block; font-size: 0.86rem; font-weight: 600; margin-bottom: 0.45rem; color: var(--ad-ink); }
  .field input, .field select { width: 100%; padding: 0.8rem 1rem; border-radius: 12px; border: 1px solid var(--ad-line); background: var(--ad-fill); font-size: 0.95rem; font-family: inherit; }
  .field input:focus, .field select:focus { outline: none; background: #ffffff; border-color: #00aeff; }
  .act-btn { height: 3rem; border: 0; border-radius: 12px; background: #00aeff; color: #ffffff; font-size: 0.96rem; font-weight: 700; cursor: pointer; }
  .act-btn:hover { background: #0095e5; }
  .act-btn:disabled { opacity: 0.65; cursor: wait; }
  .act-signin { margin: 0; text-align: center; font-size: 0.88rem; color: var(--ad-muted); }
  .act-signin a { color: #008bcc; font-weight: 600; }
  .alert { padding: 0.85rem 1rem; border-radius: 12px; font-size: 0.88rem; }
  .alert--err { background: #fef2f2; color: #b91c1c; }
  .alert--ok { background: #f0fdf4; color: #166534; }
  .alert-meta { margin-top: 0.35rem; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.8rem; opacity: 0.9; }
</style>
