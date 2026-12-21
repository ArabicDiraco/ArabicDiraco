<script lang="ts">
  import { onMount } from 'svelte';

  /**
   * "Get the App": Diraco Pay installs on the phone's home screen as a web app (no app store).
   * Android/Chrome offer an install prompt; on iPhone it is Share → Add to Home Screen.
   */
  interface InstallPrompt extends Event {
    prompt(): Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
  }

  let installEvent: InstallPrompt | null = null;
  let installed = false;
  let isIos = false;

  onMount(() => {
    isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    installed = window.matchMedia('(display-mode: standalone)').matches;
    const onPrompt = (e: Event) => {
      e.preventDefault();
      installEvent = e as InstallPrompt;
    };
    const onInstalled = () => (installed = true);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  });

  async function install() {
    if (!installEvent) return;
    await installEvent.prompt();
    const { outcome } = await installEvent.userChoice;
    if (outcome === 'accepted') installed = true;
    installEvent = null;
  }
</script>

<svelte:head>
  <title>Get the App — Diraco Pay</title>
</svelte:head>

<section class="band">
  <div class="container narrow">
    <p class="kicker">Get the App</p>
    <h1>Diraco Pay on your home screen</h1>
    <p>Open Diraco Pay with one tap, full screen, like any other app. No app store needed.</p>
  </div>
</section>

<section class="section">
  <div class="container narrow">
    <div class="card card--wide app-card">
      <img src="/icon-180.png" alt="" width="64" height="64" class="app-icon" />
      <div>
        <h3>Diraco Pay</h3>
        <p>Pay DIRACO invoices and keep your receipts.</p>
      </div>
    </div>

    {#if installed}
      <div class="alert alert--success" role="status">Diraco Pay is installed on this device.</div>
    {:else if installEvent}
      <div class="actions">
        <button type="button" class="btn btn--block" on:click={install}>Install Diraco Pay</button>
      </div>
    {/if}

    {#if !installed}
      <div class="steps">
        <div class="card" class:first={isIos}>
          <p class="kicker">iPhone and iPad (Safari)</p>
          <ol>
            <li>Tap the <strong>Share</strong> button at the bottom of Safari.</li>
            <li>Choose <strong>Add to Home Screen</strong>.</li>
            <li>Tap <strong>Add</strong>.</li>
          </ol>
        </div>
        <div class="card">
          <p class="kicker">Android (Chrome)</p>
          <ol>
            <li>Tap <strong>Install Diraco Pay</strong> above, or open the <strong>⋮</strong> menu.</li>
            <li>Choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
            <li>Confirm with <strong>Install</strong>.</li>
          </ol>
        </div>
      </div>
    {/if}
  </div>
</section>

<style>
  .app-card {
    display: flex;
    align-items: center;
    gap: 1rem;
    margin-bottom: 1.5rem;
  }

  .app-icon {
    border-radius: 14px;
    flex: none;
  }

  .actions {
    margin: 0 0 1.5rem;
  }

  .steps {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1rem;
  }

  .steps .first {
    order: -1;
  }

  ol {
    margin: 0;
    padding-left: 1.25rem;
    display: grid;
    gap: 0.5rem;
    font-size: 0.9375rem;
  }

  @media (max-width: 640px) {
    .steps {
      grid-template-columns: 1fr;
    }
  }
</style>
