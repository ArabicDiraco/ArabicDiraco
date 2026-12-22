<script lang="ts">
  import AccountShell from '$lib/components/AccountShell.svelte';
  import type { PageData } from './$types';

  export let data: PageData;

  function formatUsage(usedMb: number, limitMb: number | null) {
    const usedGb = (usedMb / 1024).toFixed(2);
    if (limitMb === null) return `${usedGb} GB used`;
    if (limitMb < 0) return `${usedGb} GB used · Unlimited`;
    return `${usedGb} GB / ${(limitMb / 1024).toFixed(0)} GB`;
  }
</script>

<svelte:head><title>Manage Data | Telebey</title></svelte:head>

{#if data.user}
  <AccountShell user={data.user}>
    <div class="dash-card">
      <div class="card-head">
        <h2>Manage Data</h2>
        <a href="/activate" class="btn-primary">Activate eSIM</a>
      </div>

      {#if data.sims.length === 0}
        <p class="muted">
          No active eSIM lines found on your account yet. Activate an eSIM to track 5G usage and APN settings.
        </p>
      {:else}
        <div class="sim-grid">
          {#each data.sims as sim (sim.id)}
            <article class="sim-card">
              <div class="row">
                <strong>{sim.planName || 'Telebey 5G Line'}</strong>
                <span class="badge" class:blocked={sim.status !== 'active'}>{sim.status}</span>
              </div>
              <p class="mono">ICCID {sim.iccid} · IMSI {sim.imsi}</p>
              <p class="usage">{formatUsage(sim.dataUsedMb, sim.planDataLimitMb)} · APN: {sim.apn}</p>
            </article>
          {/each}
        </div>
      {/if}
    </div>
  </AccountShell>
{:else}
  <section class="sub-sec">
    <div class="tb-container sub-box">
      <h1>Manage Data</h1>
      <div class="ad-card card">
        <p>Sign in with AUTHENTIC to track your 5G data usage and active eSIM lines.</p>
        <a href="/login?next=/manage-data" class="btn-primary">Sign in with AUTHENTIC</a>
      </div>
    </div>
  </section>
{/if}

<style>
  .dash-card { background: #ffffff; border: 1px solid #e2e5e9; border-radius: 16px; padding: 1.75rem; box-shadow: 0 2px 6px rgba(16, 18, 24, 0.03); }
  .card-head { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 1.25rem; }
  .card-head h2 { margin: 0; font-size: 1.35rem; }
  .muted { margin: 0; color: #64748b; line-height: 1.6; }
  .sim-grid { display: grid; gap: 0.85rem; }
  .sim-card { padding: 1.15rem 1.25rem; border-radius: 12px; background: #f8fafc; border: 1px solid #edf0f4; }
  .row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.45rem; }
  .mono { margin: 0 0 0.45rem; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.82rem; color: #64748b; }
  .usage { margin: 0; color: #1f242e; font-weight: 600; font-size: 0.92rem; }
  .badge { padding: 0.2rem 0.65rem; border-radius: 999px; background: #dcfce7; color: #166534; font-size: 0.74rem; font-weight: 700; text-transform: uppercase; }
  .badge.blocked { background: #fee2e2; color: #b91c1c; }
  .sub-sec { padding: 3.5rem 0 5rem; }
  .sub-box { max-width: 720px; }
  .card { margin-top: 1.5rem; padding: 2rem; }
  .card p { margin: 0 0 1.25rem; color: var(--ad-muted); }
  .btn-primary { display: inline-flex; align-items: center; padding: 0.6rem 1.2rem; border-radius: 10px; background: #00aeff; color: #fff; font-weight: 700; font-size: 0.88rem; text-decoration: none; }
</style>
