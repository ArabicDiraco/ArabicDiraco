<script lang="ts">
  import { enhance } from '$app/forms';
  import PhotoInput from '$lib/components/PhotoInput.svelte';
  import { href, t } from '$lib/i18n/stores';
  export let data;
  export let form;

  // Bound, so choosing another kind never resets what was typed.
  let { kind, displayName, phone, agency, licenceNo, bio } = data.profile;
  let saving = false;
  let round = 0;

  const KINDS = [
    { key: 'buyer', title: 'Buyer or renter', text: 'Save homes and chat with sellers.' },
    { key: 'seller', title: 'Private seller or landlord', text: 'Sell or rent out your own home.' },
    { key: 'agent', title: 'Agent', text: 'List homes for clients, with an advisor page after approval.' }
  ] as const;
</script>

<h1>{$t('Profile')}</h1>

{#if form?.error}<p class="ad-alert ad-alert--error" role="alert">{form.error}</p>{/if}
{#if form?.saved}<p class="ad-alert ad-alert--success" role="status">{$t('Your profile is saved.')}</p>{/if}

<form
  method="POST"
  action="?/save"
  enctype="multipart/form-data"
  use:enhance={() => {
    saving = true;
    return async ({ result, update }) => {
      await update({ reset: false });
      if (result.type === 'success') round += 1;
      saving = false;
      scrollTo({ top: 0, behavior: 'smooth' });
    };
  }}
>
  <fieldset>
    <legend>{$t('I use HomeNet as')}</legend>
    {#each KINDS as k}
      <label class="pf-kind" class:on={kind === k.key}>
        <input type="radio" name="kind" value={k.key} bind:group={kind} />
        <strong>{$t(k.title)}</strong>
        <span>{$t(k.text)}</span>
      </label>
    {/each}
  </fieldset>

  {#if kind === 'agent'}
    <p class="ad-alert pf-status">
      {#if data.profile.agent?.verified}
        {$t('Your agent page is approved.')}
        <a href={$href(`/agents/${data.profile.agent.id}`)}>{$t('View my page')}</a>
        <br />{$t('Changing your name, agency or licence number needs a new approval.')}
      {:else}
        {$t('HomeNet checks your licence before your agent page is shown.')}
      {/if}
    </p>
  {/if}

  <div class="hn-form-grid">
    <div class="span-2 pf-photo">
      <img src={data.profile.avatarUrl} alt={$t('Your photo')} />
      {#key round}<PhotoInput name="avatar" max={1} size={512} />{/key}
    </div>
    <label>
      <span>{$t('Name')}</span>
      <input class="ad-input" name="displayName" maxlength="60" required bind:value={displayName} />
    </label>
    <label>
      <span>{$t('Phone number')}</span>
      <input class="ad-input" name="phone" type="tel" dir="ltr" maxlength="30" bind:value={phone} placeholder="+971 50 000 0000" />
    </label>
    {#if kind === 'agent'}
      <label>
        <span>{$t('Agency')}</span>
        <input class="ad-input" name="agency" maxlength="80" required bind:value={agency} />
      </label>
      <label>
        <span>{$t('RERA licence number')}</span>
        <input class="ad-input" name="licenceNo" dir="ltr" maxlength="40" required bind:value={licenceNo} />
      </label>
    {:else}
      <input type="hidden" name="agency" value={agency} />
      <input type="hidden" name="licenceNo" value={licenceNo} />
    {/if}
    <label class="span-2">
      <span>{$t('About you')}</span>
      <textarea class="ad-textarea" name="bio" rows="4" maxlength="600" bind:value={bio}></textarea>
    </label>
  </div>

  <p class="pf-public">{$t('Your name, photo, phone number and text are public on your listings.')}</p>

  <div class="hn-form-actions">
    <button class="ad-btn" disabled={saving}>{$t('Save changes')}</button>
    {#if data.profile.kind === 'seller'}
      <a class="ad-btn ad-btn--outline" href={$href(`/sellers/${data.profile.id}`)}>{$t('View my page')}</a>
    {/if}
  </div>
</form>

<details class="pf-delete">
  <summary>{$t('Delete account')}</summary>
  <p>{$t('Your profile, photos, listings, messages, saved homes and requests are removed at once. This cannot be undone.')}</p>
  <form method="POST" action="?/delete">
    <label><input type="checkbox" name="sure" value="yes" required /> {$t('Yes, delete my HomeNet account')}</label>
    <button class="ad-btn ad-btn--danger">{$t('Delete account')}</button>
  </form>
</details>

<style>
  .pf-delete {
    margin-top: 2.5rem;
    color: var(--ad-muted);
  }

  .pf-delete summary {
    cursor: pointer;
    font-weight: 600;
  }

  .pf-delete form {
    display: grid;
    justify-items: start;
    gap: 1rem;
    margin-top: 1rem;
  }

  fieldset {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.75rem;
    margin: 0 0 1.25rem;
    padding: 0;
    border: 0;
  }

  legend {
    margin-bottom: 0.6rem;
    font-size: 0.82rem;
    font-weight: 500;
    color: var(--ad-muted);
  }

  .pf-kind {
    padding: 1rem;
    border: 2px solid var(--ad-line);
    border-radius: 14px;
    cursor: pointer;
    transition: border-color 160ms ease, background 160ms ease, transform 160ms ease;
  }

  .pf-kind:hover {
    transform: translateY(-2px);
  }

  .pf-kind.on {
    border-color: var(--ad-ink);
    background: var(--ad-fill);
  }

  .pf-kind input {
    accent-color: var(--ad-ink);
    margin: 0 0 0.5rem;
  }

  .pf-kind strong,
  .pf-kind span {
    display: block;
  }

  .pf-kind strong {
    color: var(--ad-ink);
  }

  .pf-kind span,
  .pf-public {
    margin-top: 0.25rem;
    font-size: 0.84rem;
    line-height: 1.5;
    color: var(--ad-muted);
  }

  .pf-public {
    margin-top: 1rem;
  }

  .pf-status {
    margin: 0 0 1.25rem;
    line-height: 1.6;
    background: var(--hn-soft);
  }

  .pf-status a {
    font-weight: 600;
    color: var(--hn-action);
  }

  .pf-photo {
    display: flex;
    align-items: center;
    gap: 1rem;
  }

  .pf-photo > img {
    width: 76px;
    height: 76px;
    border-radius: 50%;
    object-fit: cover;
  }

  @media (max-width: 640px) {
    fieldset {
      grid-template-columns: 1fr;
    }
  }
</style>
