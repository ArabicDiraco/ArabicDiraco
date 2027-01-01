<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { lang } from '$lib/i18n';

  const PERIOD = 30;
  const RING_R = 13;
  const RING_C = 2 * Math.PI * RING_R;

  interface DemoAccount {
    id: string;
    name: string;
    email: string;
    seed: number;
    icon: 'github' | 'google' | 'slack' | 'figma';
  }

  const ACCOUNTS: DemoAccount[] = [
    { id: 'gh', name: 'GitHub', email: 'name@example.com', seed: 482915, icon: 'github' },
    { id: 'gw', name: 'Google Workspace', email: 'name@example.com', seed: 731062, icon: 'google' },
    { id: 'sl', name: 'Slack', email: 'name@example.com', seed: 194835, icon: 'slack' },
    { id: 'fg', name: 'Figma', email: 'name@example.com', seed: 605248, icon: 'figma' }
  ];

  function demoCodeFor(seed: number, currentStep: number): string {
    if (currentStep === 0) {
      const s = String(seed).padStart(6, '0');
      return `${s.slice(0, 3)} ${s.slice(3)}`;
    }
    let x = (Math.imul(seed ^ 0x9e3779b9, currentStep + 1) ^ Math.imul(currentStep, 0x85ebca6b)) >>> 0;
    x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
    x = (x ^ (x >>> 16)) >>> 0;
    const num = x % 1_000_000;
    const s = String(num).padStart(6, '0');
    return `${s.slice(0, 3)} ${s.slice(3)}`;
  }

  let remaining = 19;
  let step = 0;
  let justRotated = false;
  let intervalId: ReturnType<typeof setInterval> | null = null;
  let rotateTimer: ReturnType<typeof setTimeout> | null = null;

  onMount(() => {
    intervalId = setInterval(() => {
      if (remaining <= 1) {
        step += 1;
        justRotated = true;
        if (rotateTimer) clearTimeout(rotateTimer);
        rotateTimer = setTimeout(() => {
          justRotated = false;
        }, 420);
        remaining = PERIOD;
      } else {
        remaining -= 1;
      }
    }, 1000);
  });

  onDestroy(() => {
    if (intervalId) clearInterval(intervalId);
    if (rotateTimer) clearTimeout(rotateTimer);
  });

  $: isAr = $lang === 'ar';
  $: progress = remaining / PERIOD;
  $: dashOffset = RING_C * (1 - progress);
  $: urgent = remaining <= 5;
</script>

<div class="live-phone" dir="ltr">
  <!-- iOS Status Bar -->
  <div class="lp-status">
    <span class="lp-time">9:41</span>
    <div class="lp-indicators">
      <svg viewBox="0 0 16 11" width="14" height="10" fill="#121417" aria-hidden="true">
        <rect x="0" y="7" width="2.5" height="4" rx="0.7" />
        <rect x="4" y="5" width="2.5" height="6" rx="0.7" />
        <rect x="8" y="2.5" width="2.5" height="8.5" rx="0.7" />
        <rect x="12" y="0" width="2.5" height="11" rx="0.7" />
      </svg>
      <svg viewBox="0 0 22 11" width="20" height="10" aria-hidden="true">
        <rect x="0.7" y="0.7" width="18" height="9.6" rx="2.4" fill="none" stroke="#121417" stroke-width="1.2" />
        <rect x="2.5" y="2.5" width="14.4" height="6" rx="1.2" fill="#121417" />
        <rect x="19.6" y="3.5" width="1.6" height="4" rx="0.6" fill="#121417" />
      </svg>
    </div>
  </div>

  <!-- Title & Search Bar -->
  <div class="lp-header">
    <div class="lp-title">Authenticator</div>
    <div class="lp-search">
      <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#8a9099" stroke-width="2.2" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <line x1="20" y1="20" x2="16.2" y2="16.2" />
      </svg>
      <span>{isAr ? 'ابحث في الحسابات…' : 'Search accounts…'}</span>
    </div>
  </div>

  <!-- Live Rotating 2FA Cards -->
  <div class="lp-list">
    {#each ACCOUNTS as acc (acc.id)}
      <div class="lp-card">
        <div class="lp-card-top">
          <div class="lp-card-meta">
            <span class="lp-brand-icon">
              {#if acc.icon === 'github'}
                <svg viewBox="0 0 24 24" width="20" height="20" fill="#181717" aria-hidden="true">
                  <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.11.79-.25.79-.55v-2.1c-3.2.7-3.88-1.36-3.88-1.36-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.56-.29-5.25-1.28-5.25-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.47.11-3.06 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.76 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.77.11 3.06.74.81 1.19 1.84 1.19 3.1 0 4.43-2.7 5.41-5.27 5.69.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.55A11.5 11.5 0 0 0 12 .5Z" />
                </svg>
              {:else if acc.icon === 'google'}
                <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
                  <path fill="#4285F4" d="M21.8 12.23c0-.72-.06-1.41-.18-2.08H12v3.94h5.5a4.7 4.7 0 0 1-2.04 3.09v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.51Z" />
                  <path fill="#34A853" d="M12 22c2.76 0 5.07-.91 6.76-2.47l-3.3-2.56c-.91.61-2.08.98-3.46.98-2.66 0-4.91-1.8-5.71-4.21H2.88v2.64A10.22 10.22 0 0 0 12 22Z" />
                  <path fill="#FBBC05" d="M6.29 13.74A6.14 6.14 0 0 1 5.97 12c0-.61.11-1.2.32-1.74V7.62H2.88A10.22 10.22 0 0 0 1.8 12c0 1.65.4 3.21 1.08 4.38l3.41-2.64Z" />
                  <path fill="#EA4335" d="M12 6.05c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.06 2.99 14.76 2 12 2A10.22 10.22 0 0 0 2.88 7.62l3.41 2.64C7.09 7.85 9.34 6.05 12 6.05Z" />
                </svg>
              {:else if acc.icon === 'slack'}
                <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
                  <path fill="#E01E5A" d="M6.1 14.8a2 2 0 1 1-2-2h2v2Zm1 0a2 2 0 1 1 4 0v5a2 2 0 1 1-4 0v-5Z" />
                  <path fill="#36C5F0" d="M9.1 6.1a2 2 0 1 1 2-2v2h-2Zm0 1a2 2 0 1 1 0 4h-5a2 2 0 1 1 0-4h5Z" />
                  <path fill="#2EB67D" d="M17.8 9.1a2 2 0 1 1 2 2h-2v-2Zm-1 0a2 2 0 1 1-4 0v-5a2 2 0 1 1 4 0v5Z" />
                  <path fill="#ECB22E" d="M14.8 17.8a2 2 0 1 1-2 2v-2h2Zm0-1a2 2 0 1 1 0-4h5a2 2 0 1 1 0 4h-5Z" />
                </svg>
              {:else}
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                  <path fill="#F24E1E" d="M8.5 2h3.5v6.5H8.5a3.25 3.25 0 1 1 0-6.5Z" />
                  <path fill="#FF7262" d="M12 2h3.5a3.25 3.25 0 1 1 0 6.5H12V2Z" />
                  <path fill="#A259FF" d="M8.5 8.5H12V15H8.5a3.25 3.25 0 1 1 0-6.5Z" />
                  <path fill="#1ABCFE" d="M15.5 8.5a3.25 3.25 0 1 1 0 6.5 3.25 3.25 0 0 1 0-6.5Z" />
                  <path fill="#0ACF83" d="M8.5 15H12v3.25a3.25 3.25 0 1 1-3.5-3.25Z" />
                </svg>
              {/if}
            </span>
            <div class="lp-names">
              <div class="lp-acc-name">{acc.name}</div>
              <div class="lp-acc-email">{acc.email}</div>
            </div>
          </div>
          <div class="lp-ring-wrap" class:urgent>
            <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
              <circle cx="16" cy="16" r={RING_R} fill="none" stroke="#e4e6ea" stroke-width="2.4" />
              <circle
                cx="16"
                cy="16"
                r={RING_R}
                fill="none"
                stroke={urgent ? '#d94848' : '#2fb373'}
                stroke-width="2.4"
                stroke-linecap="round"
                stroke-dasharray={RING_C}
                stroke-dashoffset={dashOffset}
                transform="rotate(-90 16 16)"
                class="lp-ring-arc"
              />
            </svg>
            <span class="lp-sec">{remaining}</span>
          </div>
        </div>
        <div class="lp-card-bottom">
          <span class="lp-code" class:rotated={justRotated} class:urgent>{demoCodeFor(acc.seed, step)}</span>
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#9aa0a9" stroke-width="1.8" aria-hidden="true">
            <rect x="9" y="9" width="11" height="11" rx="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </svg>
        </div>
      </div>
    {/each}
  </div>
</div>

<style>
  .live-phone {
    width: 100%;
    height: 100%;
    background: #ffffff;
    border: 1px solid #e3e5e9;
    border-bottom: 0;
    border-radius: 2.25rem 2.25rem 0 0;
    box-shadow: 0 18px 46px rgba(18, 20, 23, 0.08);
    padding: 0.9rem 1rem 0;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    text-align: left;
  }

  .lp-status {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0.1rem 0.35rem 0.75rem;
  }

  .lp-time {
    font-family: var(--ad-heading-font, 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif);
    font-size: 0.78rem;
    font-weight: 700;
    color: #121417;
    letter-spacing: -0.01em;
  }

  .lp-indicators {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
  }

  .lp-header {
    padding: 0 0.15rem 0.75rem;
  }

  .lp-title {
    font-family: var(--ad-heading-font, 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif);
    font-size: 1.45rem;
    font-weight: 800;
    letter-spacing: -0.03em;
    color: #121417;
    line-height: 1.15;
    margin-bottom: 0.65rem;
  }

  .lp-search {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    padding: 0.45rem 0.7rem;
    border-radius: 0.6rem;
    background: #f3f4f6;
    color: #8a9099;
    font-size: 0.76rem;
  }

  .lp-list {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }

  .lp-card {
    background: #f5f6f8;
    border: 1px solid #eceef2;
    border-radius: 0.95rem;
    padding: 0.72rem 0.85rem 0.68rem;
  }

  .lp-card-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .lp-card-meta {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    min-width: 0;
  }

  .lp-brand-icon {
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: #ffffff;
    border: 1px solid #eceef2;
    display: inline-grid;
    place-items: center;
    flex-shrink: 0;
  }

  .lp-names {
    min-width: 0;
  }

  .lp-acc-name {
    font-family: var(--ad-heading-font, 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif);
    font-size: 0.78rem;
    font-weight: 700;
    color: #121417;
    line-height: 1.2;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .lp-acc-email {
    font-size: 0.66rem;
    color: #8a9099;
    line-height: 1.25;
  }

  .lp-ring-wrap {
    position: relative;
    width: 30px;
    height: 30px;
    display: inline-grid;
    place-items: center;
    flex-shrink: 0;
  }

  .lp-ring-arc {
    transition: stroke-dashoffset 0.92s linear, stroke 240ms ease;
  }

  .lp-sec {
    position: absolute;
    font-family: var(--ad-heading-font, 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif);
    font-size: 0.62rem;
    font-weight: 700;
    color: #2fb373;
    font-variant-numeric: tabular-nums;
  }

  .lp-ring-wrap.urgent .lp-sec {
    color: #d94848;
    animation: lpUrgentPulse 0.9s ease-in-out infinite;
  }

  @keyframes lpUrgentPulse {
    0%,
    100% {
      transform: scale(1);
    }
    50% {
      transform: scale(1.12);
    }
  }

  .lp-card-bottom {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    margin-top: 0.4rem;
  }

  .lp-code {
    font-family: var(--ad-heading-font, 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif);
    font-size: 1.38rem;
    font-weight: 800;
    letter-spacing: 0.02em;
    color: #121417;
    font-variant-numeric: tabular-nums;
    line-height: 1.1;
    transition: color 240ms ease, transform 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease;
  }

  .lp-code.urgent {
    color: #c62828;
  }

  .lp-code.rotated {
    animation: lpCodeRefresh 400ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  @keyframes lpCodeRefresh {
    0% {
      opacity: 0;
      transform: translateY(6px);
    }
    100% {
      opacity: 1;
      transform: translateY(0);
    }
  }
</style>
