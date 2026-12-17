<script lang="ts">
  import { translator } from '$lib/i18n';

  let { data, form } = $props();
  const t = $derived(translator(data.lang));
</script>

<section class="login">
  <div class="ad-card edge">
    <p class="ad-kicker">{t('app.product')}</p>
    <h1 class="ad-title">{t('login.title')}</h1>
    <p class="ad-lead">{t('login.lead')}</p>
    {#if form?.failed}<p class="ad-alert ad-alert--error" role="alert">{t('login.failed')}</p>{/if}
    {#if form?.unavailable}<p class="ad-alert ad-alert--error" role="alert">{t('error.unavailable')}</p>{/if}
    <form method="POST" class="stack">
      <label class="ad-field">
        <span>{t('login.email')}</span>
        <input class="ad-input" name="email" autocomplete="username" required value={form?.email ?? ''} />
      </label>
      <label class="ad-field">
        <span>{t('login.password')}</span>
        <input class="ad-input" name="password" type="password" autocomplete="current-password" required />
      </label>
      <button class="ad-btn ad-btn--block">{t('login.submit')}</button>
    </form>
  </div>
</section>

<style>
  .login {
    max-width: 28rem;
    margin: 2rem auto;
  }
  form {
    margin-top: 0.5rem;
  }
</style>
