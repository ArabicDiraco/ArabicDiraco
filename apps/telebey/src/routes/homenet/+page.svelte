<script lang="ts">
  import type { PageData } from './$types';

  export let data: PageData;

  let name = data.user?.displayName ?? '';
  let email = data.user?.email ?? '';
  let address = '';
  let selectedProfile = data.profiles.find((p) => p.apn.includes('fwa'))?.title ?? data.profiles[0]?.title ?? 'HomeNet FWA 1Gbps';
  let sending = false;
  let error = '';
  let confirmed = '';

  function unit(u: number) {
    return u === 3 ? 'Gbps' : u === 2 ? 'Mbps' : 'Kbps';
  }

  async function requestInstall() {
    error = '';
    confirmed = '';
    sending = true;
    try {
      const res = await fetch('/api/telebey/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          kind: 'homenet',
          name,
          email,
          subject: `HomeNet 5G FWA Request · ${selectedProfile}`,
          message: `Address: ${address}\nRequested Profile: ${selectedProfile}`
        })
      });
      const body = await res.json();
      if (!res.ok) {
        error = body?.error || 'Could not submit request.';
      } else {
        confirmed = `Request ${body.item.id} received. Our network team will confirm 5G FWA coverage at your address.`;
        address = '';
      }
    } catch {
      error = 'Could not reach Telebey server.';
    } finally {
      sending = false;
    }
  }
</script>

<svelte:head><title>My HomeNet | Telebey</title></svelte:head>

<section class="hn-wrap">
  <div class="tb-container hn-grid">
    <div>
      <span class="cs-pill">Telebey 5G FWA</span>
      <h1>My HomeNet</h1>
      <p class="lead">
        High-speed 5G home internet powered by Telebey's Open5GS core. Pick an active network profile and submit your
        address for instant line provisioning.
      </p>

      <div class="prof-list">
        {#each data.profiles as p (p.id)}
          <article class="ad-card prof-card">
            <div class="prof-top">
              <strong>{p.title}</strong>
              <span class="apn">APN {p.apn}</span>
            </div>
            <p>
              Downlink {p.ambrDlValue} {unit(p.ambrDlUnit)} · Uplink {p.ambrUlValue} {unit(p.ambrUlUnit)} · 5QI {p.qosIndex}
            </p>
          </article>
        {/each}
      </div>
    </div>

    <form class="ad-card hn-form" on:submit|preventDefault={requestInstall}>
      <h2>Check Availability &amp; Order</h2>
      {#if error}<div class="alert err">{error}</div>{/if}
      {#if confirmed}<div class="alert ok">{confirmed}</div>{/if}

      <label>
        <span>Full Name</span>
        <input type="text" required bind:value={name} placeholder="Your name" />
      </label>
      <label>
        <span>Email</span>
        <input type="email" required bind:value={email} placeholder="you@example.com" />
      </label>
      <label>
        <span>Speed Profile</span>
        <select bind:value={selectedProfile}>
          {#each data.profiles as p (p.id)}
            <option value={p.title}>{p.title} (DL {p.ambrDlValue} {unit(p.ambrDlUnit)})</option>
          {/each}
        </select>
      </label>
      <label>
        <span>Installation Address</span>
        <textarea rows="3" required bind:value={address} placeholder="Street, building, apartment, city"></textarea>
      </label>
      <button type="submit" class="btn-dark" disabled={sending}>
        {sending ? 'Submitting...' : 'Request HomeNet Line'}
      </button>
    </form>
  </div>
</section>

<style>
  .hn-wrap { padding: 3.5rem 0 5rem; }
  .hn-grid { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr); gap: 2rem; align-items: start; }
  .cs-pill { display: inline-block; padding: 0.3rem 0.85rem; border-radius: 999px; background: #e5f7ff; color: #008bcc; font-size: 0.72rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; margin-bottom: 0.75rem; }
  h1 { font-size: clamp(2.1rem, 4.5vw, 3rem); margin-bottom: 0.75rem; }
  .lead { margin: 0 0 1.75rem; color: var(--ad-muted); font-size: 1.02rem; line-height: 1.6; }
  .prof-list { display: grid; gap: 0.85rem; }
  .prof-card { padding: 1.15rem 1.35rem; }
  .prof-top { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; margin-bottom: 0.35rem; }
  .apn { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.78rem; padding: 0.15rem 0.55rem; border-radius: 6px; background: var(--ad-fill); }
  .prof-card p { margin: 0; font-size: 0.88rem; color: var(--ad-muted); }
  .hn-form { padding: 1.75rem; display: grid; gap: 1rem; }
  .hn-form h2 { font-size: 1.25rem; }
  label { display: grid; gap: 0.35rem; font-size: 0.86rem; font-weight: 600; color: var(--ad-ink); }
  input, select, textarea { width: 100%; padding: 0.75rem 0.95rem; border-radius: 12px; border: 1px solid var(--ad-line); background: var(--ad-fill); font: inherit; }
  .alert { padding: 0.8rem 1rem; border-radius: 12px; font-size: 0.88rem; }
  .alert.err { background: #fef2f2; color: #b91c1c; }
  .alert.ok { background: #f0fdf4; color: #166534; }
  .btn-dark { height: 2.9rem; padding: 0 1.4rem; border: 0; border-radius: 999px; background: var(--ad-ink); color: #fff; font-weight: 600; font-size: 0.92rem; cursor: pointer; }
  @media (max-width: 860px) { .hn-grid { grid-template-columns: 1fr; } }
</style>
