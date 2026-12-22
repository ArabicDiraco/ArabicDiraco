<script lang="ts">
  import AccountShell from '$lib/components/AccountShell.svelte';
  import type { PageData } from './$types';

  export let data: PageData;

  $: activeSims = data.sims.filter((s) => s.status === 'active');
  $: primarySim = activeSims[0] ?? data.sims[0] ?? null;
  $: totalUsedMb = data.sims.reduce((sum, s) => sum + s.dataUsedMb, 0);
  $: primaryLimitMb = primarySim?.planDataLimitMb ?? null;
  $: usagePct =
    primaryLimitMb && primaryLimitMb > 0
      ? Math.min(100, Math.round((totalUsedMb / primaryLimitMb) * 100))
      : Math.min(100, Math.round((totalUsedMb / 51200) * 100));
  $: latestOrder = data.orders[0] ?? null;
</script>

<svelte:head>
  <title>My Account | Telebey</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<AccountShell user={data.user} phone={data.profile?.phone ?? ''}>
  <div class="dash-card">
    <h2>Account Information</h2>
    <div class="info-grid">
      <div class="info-tile">
        <span class="tile-lbl">Email</span>
        <strong>{data.user.email}</strong>
      </div>
      <div class="info-tile">
        <span class="tile-lbl">Phone</span>
        <strong>{data.profile?.phone || 'Not set'}</strong>
      </div>
      <div class="info-tile">
        <span class="tile-lbl">Account ID</span>
        <code class="mono">{data.user.id}</code>
      </div>
      <div class="info-tile">
        <span class="tile-lbl">Authentication</span>
        <span class="role-badge">AUTHENTIC Verified</span>
      </div>
    </div>
  </div>

  {#if data.sims.length > 0 || data.orders.length > 0}
    <div class="metrics-grid">
      <div class="dash-card">
        <h2>Data Usage</h2>
        {#if primarySim}
          <div class="usage-top">
            <span>
              {(totalUsedMb / 1024).toFixed(2)} GB /
              {primaryLimitMb && primaryLimitMb > 0 ? `${(primaryLimitMb / 1024).toFixed(0)} GB` : 'Unlimited'}
            </span>
            <span class="usage-chip">{primarySim.planName || '5G Active'}</span>
          </div>
          <div class="progress-bar">
            <div class="progress-fill" style="width: {Math.max(4, usagePct)}%"></div>
          </div>
          <p class="tile-note">APN: {primarySim.apn} · {activeSims.length} active {activeSims.length === 1 ? 'line' : 'lines'}</p>
        {:else}
          <p class="tile-note">No eSIM activated yet. Activate an eSIM to track live 5G usage.</p>
          <a href="/activate" class="btn-outline" style="margin-top:0.85rem;">Activate eSIM</a>
        {/if}
      </div>

      <div class="dash-card bill-card">
        <div>
          <h2>Latest Order &amp; Billing</h2>
          <div class="bill-amt">
            ${latestOrder ? (latestOrder.totalCents / 100).toFixed(2) : '0.00'}
          </div>
          <p class="tile-note">
            {latestOrder ? `Order ${latestOrder.id} · ${latestOrder.status}` : 'No billing statements on file yet'}
          </p>
        </div>
        <a href="/billing" class="btn-dark full">Manage Payment</a>
      </div>
    </div>

    <div class="dash-card lines-card">
      <div class="lines-head">
        <h2>Manage Lines</h2>
        <a href="/activate" class="add-line-link">Add a Line</a>
      </div>

      {#if data.sims.length === 0}
        <div class="lines-empty">
          <p class="tile-note">You have {data.orders.length} order(s) on file. Activate your eSIM to provision your line on the 5G core.</p>
          <a href="/activate" class="btn-primary">Activate eSIM</a>
        </div>
      {:else}
        <div class="lines-list">
          {#each data.sims as sim (sim.id)}
            <div class="line-row">
              <div class="line-left">
                <div class="line-icon" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <rect width="14" height="20" x="5" y="2" rx="2" ry="2" />
                    <path d="M12 18h.01" />
                  </svg>
                </div>
                <div>
                  <div class="line-num">{sim.msisdn ? `+${sim.msisdn}` : sim.iccid}</div>
                  <div class="line-meta">
                    <span class="line-tag">{sim.planName || 'Telebey 5G'}</span>
                    <span class="mono">IMSI {sim.imsi}</span>
                  </div>
                </div>
              </div>
              <div class="line-right">
                <span class="status-pill" class:blocked={sim.status !== 'active'}>{sim.status}</span>
                <a href="/manage-data" class="line-gear">Manage</a>
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  {:else}
    <div class="dash-card empty-sub">
      <h2>No Active Subscriptions</h2>
      <p>
        Get a plan or activate your eSIM to start viewing 5G data usage, managing lines, and paying bills right here.
      </p>
      <div class="empty-actions">
        <a href="/plans" class="btn-primary">View Plans</a>
        <a href="/activate" class="btn-outline">Activate eSIM</a>
      </div>
    </div>
  {/if}
</AccountShell>

<style>
  .dash-card { background: #ffffff; border: 1px solid #e2e5e9; border-radius: 16px; padding: 1.5rem; box-shadow: 0 2px 6px rgba(16, 18, 24, 0.03); }
  .dash-card h2 { font-size: 1.12rem; margin: 0 0 1rem; }
  .info-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.9rem; }
  .info-tile { background: #f8fafc; border-radius: 12px; padding: 0.85rem 1rem; display: grid; gap: 0.3rem; }
  .tile-lbl { font-size: 0.72rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; }
  .info-tile strong { font-size: 0.92rem; word-break: break-word; }
  .role-badge { display: inline-flex; width: fit-content; align-items: center; padding: 0.2rem 0.65rem; border-radius: 999px; background: #e5f7ff; color: #008bcc; border: 1px solid rgba(0, 174, 255, 0.25); font-size: 0.75rem; font-weight: 700; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.8rem; color: #64748b; word-break: break-all; }
  .metrics-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.5rem; }
  .usage-top { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; margin-bottom: 0.6rem; font-size: 0.9rem; font-weight: 600; }
  .usage-chip { padding: 0.2rem 0.55rem; border-radius: 6px; background: #e5f7ff; color: #008bcc; font-size: 0.78rem; font-weight: 700; }
  .progress-bar { width: 100%; height: 10px; border-radius: 999px; background: #e2e8f0; overflow: hidden; margin-bottom: 0.85rem; }
  .progress-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #38bdf8, #00aeff); }
  .tile-note { margin: 0; font-size: 0.84rem; color: #64748b; }
  .bill-card { display: flex; flex-direction: column; justify-content: space-between; gap: 1rem; }
  .bill-amt { font-size: 2.2rem; font-weight: 800; line-height: 1.1; color: #1f242e; margin-bottom: 0.35rem; }
  .lines-card { padding: 0; overflow: hidden; }
  .lines-head { padding: 1rem 1.5rem; background: #f8fafc; border-bottom: 1px solid #e2e5e9; display: flex; justify-content: space-between; align-items: center; }
  .lines-head h2 { margin: 0; }
  .add-line-link { font-size: 0.88rem; font-weight: 700; color: #008bcc; }
  .lines-empty { padding: 1.5rem; display: grid; gap: 1rem; justify-items: start; }
  .lines-list { display: flex; flex-direction: column; }
  .line-row { padding: 1.15rem 1.5rem; display: flex; justify-content: space-between; align-items: center; gap: 1rem; border-top: 1px solid #f1f5f9; }
  .line-row:first-child { border-top: 0; }
  .line-left { display: flex; align-items: center; gap: 0.9rem; }
  .line-icon { width: 44px; height: 44px; border-radius: 12px; background: #f1f5f9; color: #1f242e; display: grid; place-items: center; flex-shrink: 0; }
  .line-num { font-weight: 700; font-size: 1rem; }
  .line-meta { display: flex; align-items: center; gap: 0.5rem; margin-top: 0.25rem; flex-wrap: wrap; }
  .line-tag { font-size: 0.76rem; padding: 0.12rem 0.5rem; border-radius: 6px; border: 1px solid #e2e5e9; color: #475569; }
  .line-right { display: flex; align-items: center; gap: 0.75rem; }
  .status-pill { padding: 0.2rem 0.7rem; border-radius: 999px; background: #dcfce7; color: #15803d; font-size: 0.74rem; font-weight: 700; text-transform: uppercase; }
  .status-pill.blocked { background: #fee2e2; color: #b91c1c; }
  .line-gear { font-size: 0.84rem; font-weight: 600; color: #008bcc; }
  .empty-sub { padding: 2.5rem 2rem; text-align: center; }
  .empty-sub p { margin: 0 auto 1.5rem; max-width: 26rem; color: #64748b; line-height: 1.6; }
  .empty-actions { display: flex; justify-content: center; gap: 0.75rem; flex-wrap: wrap; }
  .btn-primary, .btn-dark, .btn-outline { display: inline-flex; align-items: center; justify-content: center; height: 2.75rem; padding: 0 1.4rem; border-radius: 10px; font-size: 0.9rem; font-weight: 700; text-decoration: none; }
  .btn-primary { background: #00aeff; color: #ffffff; }
  .btn-primary:hover { background: #0095e5; }
  .btn-dark { background: #1f242e; color: #ffffff; }
  .btn-dark.full { width: 100%; }
  .btn-outline { background: #f1f5f9; color: #1f242e; }
  @media (max-width: 860px) { .metrics-grid, .info-grid { grid-template-columns: 1fr; } }
</style>
