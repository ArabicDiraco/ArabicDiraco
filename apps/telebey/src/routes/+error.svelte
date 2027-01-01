<script lang="ts">
  import { l, t } from '$lib/i18n';
  import { page } from '$app/stores';
  $: missing = $page.status === 404;
</script>

<svelte:head><title>{missing ? $t('Page not found') : $t('Something went wrong')} | Telebey</title></svelte:head>

<div class="tb-container message">
  <img src="/stickers/no-signal.svg" alt="" width="210" height="210" />
  <h1>{missing ? $t('No signal on this page') : $t('We dropped the call')}</h1>
  <p>
    {missing
      ? $t('The address may have changed or been mistyped. Try one of these.')
      : $t('Something failed on our side. Try again in a minute, or tell us what you were doing.')}
  </p>
  <div class="btn-row">
    <a class="btn" href={$l('/')}>{$t('Go home')}</a>
    <a class="btn btn--soft" href={missing ? $l('/plans') : $l('/mail')}>{missing ? $t('See plans') : $t('Message support')}</a>
  </div>
</div>
