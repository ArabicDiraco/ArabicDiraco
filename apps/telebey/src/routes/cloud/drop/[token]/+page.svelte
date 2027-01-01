<script lang="ts">
  import { onMount } from 'svelte';
  import { lang, t, tx } from '$lib/i18n';
  import Guest from '$lib/cloud/Guest.svelte';
  import SendPage from '$lib/cloud/SendPage.svelte';
  import type { PageData } from './$types';

  /** Opens on a phone that scanned the code. What it sends shows up on the other screen right away. */
  export let data: PageData;

  const OVER = tx('This code has ended. Make a new one on the other screen.');
  let ended = '';
  $: phone = data.phone;
  $: until = new Intl.DateTimeFormat($lang === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { hour: '2-digit', minute: '2-digit' }).format(new Date(phone.expiresAt));

  /** For the other screen, so its owner knows where a file came from. */
  function device(): string {
    const ua = navigator.userAgent;
    if (/iPhone/.test(ua)) return 'iPhone';
    if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iPad';
    if (/Android/.test(ua)) return /Mobile/.test(ua) ? 'Android phone' : 'Android tablet';
    return /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : 'Phone';
  }

  onMount(() => {
    const timer = setTimeout(() => (ended = OVER), Math.min(2 ** 31 - 1, Math.max(0, Date.parse(phone.expiresAt) - Date.now())));
    return () => clearTimeout(timer);
  });
</script>

<svelte:head>
  <title>{$t('Send to Telebey Cloud')} | Telebey</title>
  <meta name="robots" content="noindex, nofollow" />
</svelte:head>

<Guest title={phone.folderName ? $t('Send to “{folder}”', { folder: phone.folderName }) : $t('Send to Telebey Cloud')}>
  <SendPage headers={{ 'x-wireless-token': data.token }} accept={phone.accept} maxFileBytes={phone.maxFileBytes} from={device} {ended} />
  {#if !ended}<p class="cl-fine">{$t('Works until {time}.', { time: until })} {$t('You don’t see what’s already in the folder.')}</p>{/if}
</Guest>

<style>
  p { text-align: center; }
</style>
