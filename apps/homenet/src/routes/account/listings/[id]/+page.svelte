<script lang="ts">
  import ListingForm from '$lib/components/ListingForm.svelte';
  import { t } from '$lib/i18n/stores';
  export let data;
  export let form;
</script>

<h1>{$t('Edit listing')}</h1>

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
</style>
