<script lang="ts">
  import FormMessage from '$lib/components/FormMessage.svelte';
  import Status from '$lib/components/Status.svelte';
  import { day } from '$lib/format';
  import { statusLabel, translator } from '$lib/i18n';

  let { data, form } = $props();
  const t = $derived(translator(data.lang));
  const c = $derived(data.customer);
</script>

<div class="grid">
  <section class="ad-card">
    <h2>{t('profile.title')}</h2>
    <dl class="facts">
      <dt>{t('col.reference')}</dt><dd class="mono">{c.reference}</dd>
      <dt>{t('register.legalName')}</dt><dd>{c.legalName}</dd>
      <dt>Email</dt><dd>{c.email}</dd>
      <dt>{t('register.country')}</dt><dd>{c.countryCode}</dd>
      {#if c.dateOfBirth}<dt>{t('register.dob')}</dt><dd>{c.dateOfBirth}</dd>{/if}
      {#if c.registrationNumber}<dt>{t('register.regNo')}</dt><dd>{c.registrationNumber}</dd>{/if}
      <dt>{t('overview.verification')}</dt><dd><Status value={c.verificationStatus} /></dd>
      <dt>{t('col.risk')}</dt><dd><Status value={c.riskRating} /></dd>
      <dt>{t('col.role')}</dt><dd>{statusLabel(c.myRole, data.lang)}</dd>
      <dt>{t('col.created')}</dt><dd>{day(c.createdAtUtc, data.lang)}</dd>
    </dl>
  </section>
  <section class="ad-card">
    <FormMessage {form} done={t('common.done')} />
    <form method="POST" class="stack">
      <label class="ad-field"><span>{t('register.displayName')}</span><input class="ad-input" name="displayName" value={c.displayName} maxlength="120" /></label>
      <label class="ad-field"><span>{t('register.phone')}</span><input class="ad-input" name="phone" type="tel" value={c.phone ?? ''} /></label>
      <div><button class="ad-btn">{t('profile.save')}</button></div>
    </form>
  </section>
</div>
