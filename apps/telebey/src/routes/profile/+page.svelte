<script lang="ts">
  import { l, t } from '$lib/i18n';
  import AccountShell from '$lib/components/AccountShell.svelte';
  import ConfirmEmail from '$lib/components/ConfirmEmail.svelte';
  import Devices from '$lib/components/Devices.svelte';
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
        error = $t(body?.error) || $t('Could not save settings.');
      } else {
        notice = $t('Settings saved.');
      }
    } catch {
      error = $t('Network error saving profile.');
    } finally {
      saving = false;
    }
  }
</script>

<svelte:head><title>{$t('Settings | Telebey')}</title><meta name="robots" content="noindex" /></svelte:head>

{#if data.user}
  <AccountShell user={data.user} {phone}>
    <div class="panel">
      <h2>{$t('Settings')}</h2>
      <p class="muted">{$t('Signed in with AUTHENTIC as {email}', { email: data.user.email })}</p>

      <form class="stack" on:submit|preventDefault={saveProfile}>
        {#if error}<div class="alert alert--err" role="alert">{error}</div>{/if}
        {#if notice}<div class="alert alert--ok" role="status">{notice}</div>{/if}

        <label class="field">{$t('Contact phone')}
          <input class="input" type="tel" bind:value={phone} placeholder="+971 5X XXX XXXX" />
        </label>
        <label class="field">APN
          <input class="input" type="text" bind:value={preferredApn} placeholder="internet" />
        </label>
        <label class="field">{$t('Language for messages')}
          <select class="input" bind:value={language}>
            <option value="en">English</option>
            <option value="ar">العربية</option>
          </select>
        </label>
        <label class="chk">
          <input type="checkbox" bind:checked={billingAlerts} />
          <span>{$t('Tell me about bills and data use')}</span>
        </label>

        <button type="submit" class="btn btn--small" disabled={saving}>
          {saving ? $t('Saving…') : $t('Save settings')}
        </button>
      </form>
    </div>
    {#if data.address}<ConfirmEmail {...data.address} />{/if}
    <Devices items={data.devices} />
    <div class="panel">
      <h2>{$t('Security')}</h2>
      <p class="muted">{$t('You sign in with your face or fingerprint in AUTHENTIC. Telebey has no password for you, so there is none to change or to steal.')}</p>
      <p class="muted">{$t('Lost your phone? Message support and we’ll block your line. You can also block it yourself in the Telebey app on another phone.')}</p>
      <a class="btn btn--soft btn--small" href={$l('/mail')}>{$t('Message support')}</a>
    </div>
  </AccountShell>
{:else}
  <div class="tb-container message">
    <img src="/stickers/hello.svg" alt="" />
    <h1>{$t('Settings')}</h1>
    <p>{$t('Sign in to change your settings.')}</p>
    <a href={$l('/login?next=/profile')} class="btn">{$t('Sign in')}</a>
  </div>
{/if}

<style>
  .panel .muted { margin: 0.6rem 0; }
  .stack { margin-top: 1.5rem; max-width: 30rem; justify-items: start; }
  .stack > :global(*) { width: 100%; }
  .stack .btn { width: auto; }
  .chk { display: flex; align-items: center; gap: 0.6rem; font-weight: 600; color: var(--ink); }
  .chk input { width: 1.25rem; height: 1.25rem; accent-color: var(--deep); }
</style>
