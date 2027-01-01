<script lang="ts">
  import ListingForm from '$lib/components/ListingForm.svelte';
  import { t } from '$lib/i18n/stores';
  import { LISTING_STATES, listingState } from '$lib/types';
  export let data;
  export let form;
  $: state = listingState(data.property);
</script>

<h1>{$t('Edit listing')}</h1>
<p class="le-state">
  <strong>{$t(LISTING_STATES[state])}</strong>
  {#if state === 'waiting'}
    {$t('HomeNet is checking this home. Until it is approved, visitors cannot see it.')}
  {:else if state === 'refused'}
    {data.property.reviewNote}
    {$t('Visitors cannot see this home. Change it and save it to send it in again.')}
  {/if}
</p>

<ListingForm
  action="?/save"
  property={data.property}
  agents={data.agents}
  isAgent={data.profile.kind === 'agent'}
  error={form?.error}
/>

<form
  method="POST"
  action="?/delete"
  on:submit={(e) => {
    if (!confirm($t('Delete this listing and its photos? This cannot be undone.'))) e.preventDefault();
  }}
>
  <button class="ad-btn ad-btn--danger">{$t('Delete listing')}</button>
</form>

<style>
  form {
    margin-top: 1.5rem;
  }

  .le-state {
    margin: 0.5rem 0 0;
    line-height: 1.6;
    color: var(--ad-muted);
    white-space: pre-line;
  }

  .le-state strong {
    color: var(--ad-ink);
  }
</style>
