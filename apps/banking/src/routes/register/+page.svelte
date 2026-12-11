<script lang="ts">
  import FormMessage from '$lib/components/FormMessage.svelte';
  import { translator } from '$lib/i18n';
  import { CURRENCIES } from '$lib/types';

  let { data, form } = $props();
  const t = $derived(translator(data.lang));
  const v = $derived((form?.values ?? {}) as Record<string, string | undefined>);
  let type = $state('personal');
</script>

<section class="stack" style="max-width: 44rem">
  <div>
    <a href="/" class="muted">← {t('common.back')}</a>
    <h1 class="ad-title">{t('register.title')}</h1>
  </div>
  <p class="ad-alert ad-alert--warn">{t('register.note')}</p>
  <FormMessage {form} />
  <form method="POST" class="ad-card edge stack">
    <fieldset class="stack">
      <legend class="ad-kicker">{t('register.type')}</legend>
      <div class="ad-tabs" role="radiogroup">
        <label class="ad-check"><input type="radio" name="type" value="personal" bind:group={type} /> {t('register.personal')}</label>
        <label class="ad-check"><input type="radio" name="type" value="business" bind:group={type} /> {t('register.business')}</label>
      </div>
    </fieldset>
    <div class="form-grid">
      <label class="ad-field"><span>{t('register.displayName')}</span><input class="ad-input" name="displayName" required value={v.displayName ?? ''} /></label>
      <label class="ad-field"><span>{t('register.legalName')}</span><input class="ad-input" name="legalName" required value={v.legalName ?? ''} /></label>
      {#if type === 'personal'}
        <label class="ad-field"><span>{t('register.dob')}</span><input class="ad-input" name="dateOfBirth" type="date" required value={v.dateOfBirth ?? ''} /></label>
      {:else}
        <label class="ad-field"><span>{t('register.regNo')}</span><input class="ad-input" name="registrationNumber" required value={v.registrationNumber ?? ''} /></label>
      {/if}
      <label class="ad-field"><span>{t('register.country')}</span><input class="ad-input" name="countryCode" maxlength="2" required value={v.countryCode ?? 'AE'} /></label>
      <label class="ad-field"><span>{t('register.phone')}</span><input class="ad-input" name="phone" type="tel" value={v.phone ?? ''} /></label>
      <label class="ad-field">
        <span>{t('register.currency')}</span>
        <select class="ad-input" name="currency">
          {#each CURRENCIES as c}<option value={c} selected={(v.currency ?? 'AED') === c}>{c}</option>{/each}
        </select>
      </label>
    </div>
    <div><button class="ad-btn">{t('register.submit')}</button></div>
  </form>
</section>

<style>
  fieldset {
    border: 0;
  }
</style>
