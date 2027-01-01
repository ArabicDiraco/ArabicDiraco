<script lang="ts">
  import { onMount } from 'svelte';
  import { t, tx } from '$lib/i18n';

  const STEPS = {
    iphone: [
      tx('Connect to Wi-Fi and open Settings, then Mobile Service. Some iPhones call it Cellular or Mobile Data.'),
      tx('Tap Add eSIM, then Use QR Code.'),
      tx('Scan the code, or tap Enter Details Manually and copy in the SM-DP+ address and the activation code.'),
      tx('Turn on Data Roaming for this line if you use it abroad.')
    ],
    android: [
      tx('Connect to Wi-Fi and open Settings, then Network and internet, then SIMs. On a Samsung it is Connections, then SIM manager.'),
      tx('Tap Add eSIM or Download a SIM, then scan the code.'),
      tx('No camera? Choose to enter the code by hand. Some phones want it as LPA:1$, the SM-DP+ address, $ and the activation code.'),
      tx('Turn on Roaming for this SIM if you use it abroad.')
    ]
  };
  let phone: keyof typeof STEPS = 'iphone';
  onMount(() => { if (/Android/.test(navigator.userAgent)) phone = 'android'; });
</script>

<section class="panel" id="install">
  <div class="panel-head">
    <h2>{$t('Add an eSIM to your phone')}</h2>
    <div class="seg" role="group" aria-label={$t('Your phone')}>
      <button type="button" aria-pressed={phone === 'iphone'} on:click={() => (phone = 'iphone')}>iPhone</button>
      <button type="button" aria-pressed={phone === 'android'} on:click={() => (phone = 'android')}>Android</button>
    </div>
  </div>
  <ol>{#each STEPS[phone] as step}<li>{$t(step)}</li>{/each}</ol>
  <p class="fine">{$t('Most eSIM codes work once. Don’t delete the eSIM from your phone while you still need it.')}</p>
</section>

<style>
  .seg { display: flex; padding: 3px; border-radius: var(--r-s); background: var(--pale); }
  .seg button { padding: 0.35rem 0.85rem; border: 0; border-radius: 6px; background: none; color: var(--ink); font-weight: 600; }
  .seg button[aria-pressed='true'] { background: var(--ink); color: #fff; }
  ol { margin: 0 0 1rem; padding-inline-start: 1.3rem; display: grid; gap: 0.6rem; }
</style>
