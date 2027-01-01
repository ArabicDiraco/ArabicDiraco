<script lang="ts">
  import { browser } from '$app/environment';
  import { onDestroy, onMount } from 'svelte';

  export let open = false;
  export let mode: 'offline' | 'poor' = 'offline';
  export let onRetry: () => void | Promise<void> = () => {};
  export let onDismiss: () => void = () => {};

  interface NetworkInfoLike extends EventTarget {
    type?: string;
    effectiveType?: string;
    downlink?: number;
    rtt?: number;
    saveData?: boolean;
  }

  let netType = 'Wi-Fi / Local network';
  let netQuality = 'No signal';
  let netSpeed = '0 Mbps · No response';
  let browserInfo = 'Browser';
  let checking = false;

  function getConnection(): NetworkInfoLike | null {
    if (!browser) return null;
    const nav = navigator as Navigator & {
      connection?: NetworkInfoLike;
      mozConnection?: NetworkInfoLike;
      webkitConnection?: NetworkInfoLike;
    };
    return nav.connection || nav.mozConnection || nav.webkitConnection || null;
  }

  function detectBrowser(): string {
    if (!browser) return 'Browser';
    const ua = navigator.userAgent || '';
    let name = 'Browser';
    if (/Edg\//.test(ua)) name = 'Microsoft Edge';
    else if (/OPR\/|Opera/.test(ua)) name = 'Opera';
    else if (/Firefox\//.test(ua)) name = 'Firefox';
    else if (/Chrome\//.test(ua) && !/Edg\//.test(ua)) name = 'Chrome';
    else if (/Safari\//.test(ua) && !/Chrome\//.test(ua)) name = 'Safari';

    let os = 'Unknown OS';
    if (/iPhone|iPad|iPod/.test(ua)) os = 'iOS';
    else if (/Android/.test(ua)) os = 'Android';
    else if (/Mac OS X/.test(ua)) os = 'macOS';
    else if (/Windows/.test(ua)) os = 'Windows';
    else if (/Linux/.test(ua)) os = 'Linux';

    return `${name} on ${os}`;
  }

  function refreshDiagnostics() {
    if (!browser) return;
    const conn = getConnection();
    const online = navigator.onLine;
    const rawType = conn?.type ? String(conn.type) : '';
    const eff = conn?.effectiveType ? String(conn.effectiveType) : '';
    const downlink = typeof conn?.downlink === 'number' ? conn.downlink : null;
    const rtt = typeof conn?.rtt === 'number' ? conn.rtt : null;
    const saveData = conn?.saveData ? ' · Data Saver on' : '';

    const typeMap: Record<string, string> = {
      wifi: 'Wi-Fi',
      cellular: 'Mobile data',
      ethernet: 'Ethernet',
      none: 'Disconnected',
      unknown: 'Wi-Fi / Local network'
    };

    browserInfo = detectBrowser();

    if (!online || mode === 'offline') {
      netType = rawType && typeMap[rawType] ? `${typeMap[rawType]} (offline)` : 'Wi-Fi / Network offline';
      netQuality = 'No signal (offline)';
      netSpeed = '0 Mbps · No response';
    } else {
      netType = `${typeMap[rawType] || 'Wi-Fi / Mobile network'}${eff ? ` (${eff.toUpperCase()})` : ''}`;
      netQuality = `${eff ? eff.toUpperCase() : 'Weak / unstable'}${saveData}`;
      const parts: string[] = [];
      if (downlink !== null) parts.push(`${downlink.toFixed(downlink < 1 ? 2 : 1)} Mbps`);
      if (rtt !== null && rtt > 0) parts.push(`${rtt} ms ping`);
      netSpeed = parts.length > 0 ? parts.join(' · ') : 'Slow response';
    }
  }

  async function handleRetry() {
    checking = true;
    refreshDiagnostics();
    try {
      await onRetry();
    } finally {
      setTimeout(() => {
        checking = false;
      }, 600);
    }
  }

  let conn: NetworkInfoLike | null = null;
  onMount(() => {
    refreshDiagnostics();
    conn = getConnection();
    conn?.addEventListener?.('change', refreshDiagnostics);
    window.addEventListener('online', refreshDiagnostics);
    window.addEventListener('offline', refreshDiagnostics);
  });

  onDestroy(() => {
    conn?.removeEventListener?.('change', refreshDiagnostics);
    if (browser) {
      window.removeEventListener('online', refreshDiagnostics);
      window.removeEventListener('offline', refreshDiagnostics);
    }
  });

  $: if (open && browser) refreshDiagnostics();
</script>

{#if open}
  <div class="tb-offline-screen" role="alertdialog" aria-modal="true" aria-labelledby="tb-offline-title">
    <div class="tb-offline-inner">
      <img class="tb-offline-sticker" src="/stickers/no-signal.svg" alt="No signal" width="185" height="185" />
      <h1 id="tb-offline-title">
        {mode === 'poor' ? 'Connection is too weak' : 'No internet connection'}
      </h1>
      <p class="tb-offline-lead">
        {mode === 'poor'
          ? 'Your Wi-Fi or mobile signal is too slow to load this page. Check your connection and try again.'
          : 'Your device is offline right now. Check your Wi-Fi or mobile data — we will reconnect automatically once signal returns.'}
      </p>
      <p class="tb-offline-ar" lang="ar" dir="rtl">
        لا يوجد اتصال بالإنترنت أو الاتصال ضعيف حالياً. تحقق من شبكة الواي فاي أو بيانات الجوال ثم حاول مرة أخرى.
      </p>

      <section class="tb-offline-card" aria-label="Wi-Fi and browser connection info">
        <div class="tb-offline-card-head">
          <span class="tb-offline-card-title">Wi-Fi &amp; Browser Status</span>
          <span class="tb-offline-pill" data-mode={mode}>
            <span class="tb-offline-dot" aria-hidden="true"></span>
            {mode === 'poor' ? 'Poor signal' : 'No internet'}
          </span>
        </div>

        <dl class="tb-offline-grid">
          <div>
            <dt>Wi-Fi / Network</dt>
            <dd>{netType}</dd>
          </div>
          <div>
            <dt>Signal quality</dt>
            <dd>{netQuality}</dd>
          </div>
          <div>
            <dt>Speed &amp; latency</dt>
            <dd>{netSpeed}</dd>
          </div>
          <div>
            <dt>Browser &amp; device</dt>
            <dd>{browserInfo}</dd>
          </div>
        </dl>

        <ul class="tb-offline-tips">
          <li>Make sure Wi-Fi or mobile data is turned on and Airplane Mode is off.</li>
          <li>Check your router, modem, or 5G HomeNet signal and reconnect to Wi-Fi.</li>
          <li>Once your connection returns, Telebey reconnects automatically.</li>
        </ul>
      </section>

      <div class="tb-offline-actions">
        <button type="button" class="tb-offline-btn" on:click={handleRetry} disabled={checking}>
          {checking ? 'Checking signal…' : 'Try again'}
        </button>
        <button type="button" class="tb-offline-btn tb-offline-btn--light" on:click={onDismiss}>
          Stay on page
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .tb-offline-screen {
    position: fixed;
    inset: 0;
    z-index: 250;
    background: #2296f3;
    color: #10203a;
    overflow-y: auto;
    display: grid;
    place-items: center;
    padding: clamp(1rem, 3vw, 2rem) 1.25rem;
  }

  .tb-offline-inner {
    width: min(100%, 36rem);
    display: grid;
    gap: 0.85rem;
  }

  .tb-offline-sticker {
    width: 145px;
    height: auto;
  }

  .tb-offline-inner h1 {
    margin: 0;
    font-family: var(--font-display);
    font-size: clamp(2rem, 4.4vw, 2.55rem);
    line-height: 1.05;
    color: #10203a;
  }

  .tb-offline-lead {
    margin: 0;
    font-size: 1.1rem;
    line-height: 1.5;
    color: #10203a;
  }

  .tb-offline-ar {
    margin: 0;
    font-size: 1.02rem;
    line-height: 1.65;
    color: #10203a;
    opacity: 0.92;
  }

  .tb-offline-card {
    margin-top: 0.3rem;
    padding: 1.15rem 1.25rem;
    border-radius: 16px;
    background: rgba(255, 255, 255, 0.95);
    color: #10203a;
    display: grid;
    gap: 0.9rem;
  }

  .tb-offline-card-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .tb-offline-card-title {
    font-size: 0.82rem;
    font-weight: 800;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: #4f627d;
  }

  .tb-offline-pill {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.22rem 0.7rem;
    border-radius: 999px;
    background: #fee9e4;
    color: #b42318;
    font-size: 0.82rem;
    font-weight: 700;
  }

  .tb-offline-pill[data-mode='poor'] {
    background: #fef3dc;
    color: #9a5b00;
  }

  .tb-offline-dot {
    width: 7px;
    height: 7px;
    border-radius: 999px;
    background: currentColor;
  }

  .tb-offline-grid {
    margin: 0;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.7rem 1rem;
  }

  .tb-offline-grid dt {
    font-size: 0.78rem;
    font-weight: 700;
    color: #56657c;
  }

  .tb-offline-grid dd {
    margin: 0.12rem 0 0;
    font-size: 0.94rem;
    font-weight: 700;
    color: #10203a;
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }

  .tb-offline-tips {
    margin: 0;
    padding: 0.75rem 0 0 1.15rem;
    border-top: 1px solid #e7ecf4;
    display: grid;
    gap: 0.3rem;
    font-size: 0.88rem;
    color: #2b3a52;
  }

  .tb-offline-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.65rem;
    margin-top: 0.2rem;
  }

  .tb-offline-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 2.95rem;
    padding: 0.6rem 1.35rem;
    border: 0;
    border-radius: 10px;
    background: #10203a;
    color: #ffffff;
    font-family: var(--font-display);
    font-weight: 700;
    font-size: 0.98rem;
  }

  .tb-offline-btn:hover {
    background: #1e355c;
  }

  .tb-offline-btn--light {
    background: rgba(255, 255, 255, 0.92);
    color: #10203a;
  }

  .tb-offline-btn--light:hover {
    background: #ffffff;
  }

  @media (max-width: 520px) {
    .tb-offline-grid {
      grid-template-columns: 1fr;
    }
    .tb-offline-sticker {
      width: 155px;
    }
  }
</style>
