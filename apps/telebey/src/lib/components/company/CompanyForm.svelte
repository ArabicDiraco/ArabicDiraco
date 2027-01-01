<script lang="ts">
  import { createEventDispatcher, onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import ConfirmEmail from '$lib/components/ConfirmEmail.svelte';
  import { CITIES } from '$lib/data/cities';
  import { l, lang, t } from '$lib/i18n';
  import { post } from '$lib/post';
  import { regionName } from '$lib/region';

  /** Opens a company account, or changes one. The site checks it right away. */
  export let countries: string[];
  export let company: { id: string; name: string; country: string; registration: string; tax: string; address: string; city: string } | null = null;

  const dispatch = createEventDispatcher<{ done: { id: string } }>();
  const KEPT = 'telebey-company';

  let name = company?.name ?? '';
  let country = company?.country ?? countries[0] ?? 'AE';
  let registration = company?.registration ?? '';
  let tax = company?.tax ?? '';
  let address = company?.address ?? '';
  let city = company?.city ?? (CITIES[country] ? 'Dubai' : '');
  let busy = false;
  let error = '';
  /** Sent, but their email address has to be confirmed first. After the code it goes on by itself. */
  let waiting = false;

  $: user = $page.data.user;
  $: if (waiting && user && !user.confirm) {
    waiting = false;
    void send();
  }

  async function send() {
    if (busy) return;
    const details = { name: name.trim(), tax: tax.trim(), address: address.trim(), city: city.trim() };
    if (!user) {
      try { sessionStorage.setItem(KEPT, JSON.stringify({ ...details, country, registration: registration.trim() })); } catch { /* private browsing: they type it again */ }
      await goto($l('/login?next=/business'));
      return;
    }
    busy = true;
    const res = company
      ? await post<{ company: { id: string } }>(`/api/telebey/companies/${company.id}`, details, 'PATCH')
      : await post<{ company: { id: string } }>('/api/telebey/companies', { ...details, country, registration: registration.trim() });
    busy = false;
    error = res.error;
    if (error && !company && user.confirm) {
      waiting = true;
      error = '';
    }
    if (!error && !waiting) dispatch('done', { id: res.body.company?.id ?? company?.id ?? '' });
  }

  onMount(() => {
    if (company) return;
    try {
      const kept = sessionStorage.getItem(KEPT);
      if (!kept) return;
      if (user) sessionStorage.removeItem(KEPT);
      ({ name = '', country = country, registration = '', tax = '', address = '', city = city } = JSON.parse(kept));
      if (user && name) {
        document.getElementById('open')?.scrollIntoView();
        void send();
      }
    } catch { /* not ours, or storage is off */ }
  });
</script>

{#if waiting && user}
  <ConfirmEmail email={user.email} sure={false} canConfirm />
{:else}
  <form class="stack" on:submit|preventDefault={send}>
    <label class="field">{$t('Name of the company')}<input class="input" autocomplete="organization" required maxlength="100" bind:value={name} /></label>
    {#if !company}
      {#if countries.length > 1}
        <label class="field">{$t('Country')}<select class="input" bind:value={country}>{#each countries as c (c)}<option value={c}>{regionName(c, $lang)}</option>{/each}</select></label>
      {/if}
      <label class="field">{$t('Trade licence number')}<input class="input" autocomplete="off" required maxlength="40" bind:value={registration} /><small>{$t('It’s on your trade licence.')}</small></label>
    {/if}
    <label class="field">{$t('Tax number, if you have one')}<input class="input" autocomplete="off" maxlength="40" bind:value={tax} /><small>{$t('It shows on your bills.')}</small></label>
    <div class="pair">
      <label class="field">{$t('Address')}<input class="input" autocomplete="street-address" required maxlength="200" bind:value={address} /></label>
      <label class="field">{$t('City')}
        {#if CITIES[country]}
          <select class="input" bind:value={city}>{#each [...new Set([...CITIES[country], city])].filter(Boolean) as c (c)}<option value={c}>{$t(c)}</option>{/each}</select>
        {:else}
          <input class="input" autocomplete="address-level2" required maxlength="60" bind:value={city} />
        {/if}
      </label>
    </div>
    {#if error}<p class="alert alert--err" role="alert">{error}</p>{/if}
    <button type="submit" class="btn" class:btn--ink={!company} class:btn--wide={!company} disabled={busy}>
      {busy ? $t('Checking…') : company ? $t('Save') : user ? $t('Open my company account') : $t('Sign in and open my account')}
    </button>
  </form>
{/if}

<style>
  .pair { display: grid; grid-template-columns: 1.7fr 1fr; gap: 0.8rem; }
  .field { min-width: 0; align-content: start; }
  select.input { padding-inline-end: 0.4rem; text-overflow: ellipsis; }
  @media (max-width: 420px) { .pair { grid-template-columns: minmax(0, 1fr); } }
</style>
