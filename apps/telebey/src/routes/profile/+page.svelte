<script lang="ts">
  import AccountShell from '$lib/components/AccountShell.svelte';
  import type { PageData } from './$types';

  export let data: PageData;

  let phone = data.profile?.phone ?? '';
  let preferredApn = data.profile?.preferredApn ?? 'internet';
  let billingAlerts = data.profile?.billingAlerts ?? true;
  let language = data.profile?.language ?? 'en';
  let saving = false;
  let notice = '';
  let error = '';

  async function saveProfile() {
    saving = true;
    notice = '';
    error = '';
    try {
      const res = await fetch('/api/telebey/profile', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ phone, preferredApn, billingAlerts, language })
      });
      const body = await res.json();
      if (!res.ok) {
        error = body?.error || 'Could not save settings.';
      } else {
        notice = 'Profile preferences saved.';
      }
    } catch {
      error = 'Network error saving profile.';
    } finally {
      saving = false;
    }
  }
</script>

<svelte:head><title>Profile Settings | Telebey</title></svelte:head>

{#if data.user}
  <AccountShell user={data.user} {phone}>
    <div class="dash-card">
      <h2>Profile Settings</h2>
      <div class="id-block">
        <p><strong>Display name:</strong> {data.user.displayName}</p>
        <p><strong>Username:</strong> @{data.user.username}</p>
        <p><strong>Email:</strong> {data.user.email}</p>
        <p><strong>Sign-in method:</strong> AUTHENTIC (Secure Enclave)</p>
      </div>

      <form class="pref-form" on:submit|preventDefault={saveProfile}>
        {#if error}<div class="alert err">{error}</div>{/if}
        {#if notice}<div class="alert ok">{notice}</div>{/if}

        <label>
          <span>Contact Phone</span>
          <input type="tel" bind:value={phone} placeholder="e.g. +971 50 123 4567" />
        </label>
        <label>
          <span>Preferred 5G APN</span>
          <input type="text" bind:value={preferredApn} placeholder="internet" />
        </label>
        <label>
          <span>Preferred Language</span>
          <select bind:value={language}>
            <option value="en">English</option>
            <option value="es">Español</option>
            <option value="ar">العربية</option>
          </select>
        </label>
        <label class="chk">
          <input type="checkbox" bind:checked={billingAlerts} />
          <span>Receive billing &amp; data usage notifications</span>
        </label>

        <button type="submit" class="btn-primary" disabled={saving}>
          {saving ? 'Saving...' : 'Save Preferences'}
        </button>
      </form>
    </div>
  </AccountShell>
{:else}
  <section class="sub-sec">
    <div class="tb-container sub-box">
      <h1>Profile Settings</h1>
      <div class="ad-card card">
        <p>Sign in with AUTHENTIC to manage your Telebey profile settings.</p>
        <a href="/login?next=/profile" class="btn-primary">Sign in with AUTHENTIC</a>
      </div>
    </div>
  </section>
{/if}

<style>
  .dash-card { background: #ffffff; border: 1px solid #e2e5e9; border-radius: 16px; padding: 1.75rem; box-shadow: 0 2px 6px rgba(16, 18, 24, 0.03); display: grid; gap: 1.25rem; }
  .dash-card h2 { margin: 0; font-size: 1.35rem; }
  .id-block { display: grid; gap: 0.45rem; padding-bottom: 1.15rem; border-bottom: 1px solid #e2e5e9; }
  .id-block p { margin: 0; color: var(--ad-text); font-size: 0.92rem; }
  .pref-form { display: grid; gap: 1rem; }
  label { display: grid; gap: 0.35rem; font-size: 0.86rem; font-weight: 600; color: var(--ad-ink); }
  label.chk { display: flex; align-items: center; gap: 0.55rem; font-weight: 500; }
  input[type='tel'], input[type='text'], select { width: 100%; padding: 0.7rem 0.9rem; border-radius: 12px; border: 1px solid var(--ad-line); background: var(--ad-fill); font: inherit; }
  .alert { padding: 0.75rem 1rem; border-radius: 12px; font-size: 0.86rem; }
  .alert.err { background: #fef2f2; color: #b91c1c; }
  .alert.ok { background: #f0fdf4; color: #166534; }
  .sub-sec { padding: 3.5rem 0 5rem; }
  .sub-box { max-width: 720px; }
  .card { margin-top: 1.5rem; padding: 2rem; }
  .card p { margin: 0 0 1.25rem; color: var(--ad-muted); }
  .btn-primary { display: inline-flex; width: fit-content; border: 0; padding: 0.7rem 1.35rem; border-radius: 10px; background: #00aeff; color: #fff; font-weight: 700; font-size: 0.9rem; cursor: pointer; text-decoration: none; }
</style>
