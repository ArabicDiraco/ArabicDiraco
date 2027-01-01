<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { lang } from '$lib/i18n';

  $: isAr = $lang === 'ar';

  // Animated 4-phase SIM activation cycle:
  // 0: Ready ("+ Add mobile plan" highlighted)
  // 1: Adding Telebey eSIM card smoothly sliding in
  // 2: Toggle flips ON (Telebey blue)
  // 3: Connected! Full 5G signal bars + "Telebey 5G · Active" preferred SIM
  let phase = 2;
  let userManual = false;
  let esimOn = true;
  let planAdded = true;
  let addingPress = false;
  let timer: ReturnType<typeof setInterval> | null = null;

  function applyPhase(p: number) {
    phase = p;
    addingPress = p === 0;
    planAdded = p >= 1;
    esimOn = p >= 2;
  }

  function startCycle() {
    if (timer) clearInterval(timer);
    applyPhase(0);
    let step = 0;
    timer = setInterval(() => {
      if (userManual) return;
      step = (step + 1) % 4;
      applyPhase(step);
    }, 2200);
  }

  function toggleInteractive() {
    userManual = true;
    if (!planAdded) {
      planAdded = true;
      esimOn = true;
      phase = 3;
      return;
    }
    esimOn = !esimOn;
    phase = esimOn ? 3 : 1;
  }

  function tapAddPlan() {
    userManual = true;
    addingPress = true;
    planAdded = true;
    setTimeout(() => {
      addingPress = false;
      esimOn = true;
      phase = 3;
    }, 380);
  }

  onMount(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      applyPhase(3);
      return;
    }
    startCycle();
  });

  onDestroy(() => {
    if (timer) clearInterval(timer);
  });

  $: signalBars = esimOn ? (phase >= 3 ? 4 : 3) : 1;
</script>

<div class="sim-phone-stage" dir="ltr">
  <!-- Subtle animated pulse rings behind the phone when SIM is ON -->
  <div class="sim-phone-glow" class:active={esimOn} aria-hidden="true"></div>

  <div class="sim-phone">
    <!-- Side hardware buttons matching clean phone frame -->
    <span class="hw-btn hw-btn-1" aria-hidden="true"></span>
    <span class="hw-btn hw-btn-2" aria-hidden="true"></span>

    <div class="sim-screen">
      <!-- iOS Status Bar -->
      <div class="st-bar">
        <span class="st-time">9:41</span>
        <div class="st-right">
          {#if esimOn && phase >= 3}
            <span class="st-5g">5G</span>
          {/if}
          <!-- Animated signal bars -->
          <svg class="st-signal" viewBox="0 0 18 12" width="16" height="11" aria-hidden="true">
            <rect x="0" y="8" width="3" height="4" rx="0.8" class:lit={signalBars >= 1} />
            <rect x="4.5" y="5.5" width="3" height="6.5" rx="0.8" class:lit={signalBars >= 2} />
            <rect x="9" y="3" width="3" height="9" rx="0.8" class:lit={signalBars >= 3} />
            <rect x="13.5" y="0.5" width="3" height="11.5" rx="0.8" class:lit={signalBars >= 4} />
          </svg>
          <!-- Wi-Fi icon -->
          <svg viewBox="0 0 16 12" width="14" height="11" fill="none" stroke="#181c22" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">
            <path d="M1.5 4.2a9.5 9.5 0 0 1 13 0" />
            <path d="M4.2 7a5.6 5.6 0 0 1 7.6 0" />
            <circle cx="8" cy="10.2" r="1.1" fill="#181c22" stroke="none" />
          </svg>
          <!-- Battery -->
          <svg viewBox="0 0 24 12" width="21" height="11" aria-hidden="true">
            <rect x="0.8" y="1" width="19.4" height="10" rx="2.5" fill="none" stroke="#181c22" stroke-width="1.4" />
            <rect x="2.6" y="2.8" width="15.8" height="6.4" rx="1.2" fill="#181c22" />
            <rect x="21.2" y="4" width="1.8" height="4" rx="0.8" fill="#181c22" />
          </svg>
        </div>
      </div>

      <!-- SIMs section -->
      <div class="sec-label">{isAr ? 'شرائح SIM' : 'SIMs'}</div>

      <div class="sim-card-group">
        <!-- eSIMs toggle row -->
        <div class="sim-row">
          <div class="sim-row-left">
            <span class="sim-t-badge" class:on={esimOn}>
              <img src="/icon-196.png" alt="" width="24" height="24" />
            </span>
            <div>
              <strong class="sim-row-title">{isAr ? 'شريحة eSIM' : 'eSIMs'}</strong>
              <span class="sim-row-sub" class:on={esimOn}>
                {#if esimOn && phase >= 3}
                  {isAr ? 'Telebey 5G • نشط' : 'Telebey 5G • Active'}
                {:else if esimOn}
                  {isAr ? 'جارٍ التفعيل…' : 'Switching on…'}
                {:else if planAdded}
                  {isAr ? 'جاهز للتشغيل' : 'Ready to switch on'}
                {:else}
                  {isAr ? 'أضف باقتك' : 'Add your plan'}
                {/if}
              </span>
            </div>
          </div>

          <button
            type="button"
            class="ios-toggle"
            class:on={esimOn}
            role="switch"
            aria-checked={esimOn}
            aria-label={isAr ? 'تبديل شريحة eSIM' : 'Toggle eSIM'}
            on:click={toggleInteractive}
          >
            <span class="ios-knob"></span>
          </button>
        </div>

        <!-- + Add mobile plan row -->
        <button
          type="button"
          class="add-plan-row"
          class:pressed={addingPress}
          on:click={tapAddPlan}
        >
          <span class="add-plus" aria-hidden="true">+</span>
          <span>{isAr ? 'إضافة باقة جوال' : 'Add mobile plan'}</span>
          {#if addingPress}
            <span class="tap-ring" aria-hidden="true"></span>
          {/if}
        </button>
      </div>
    </div>
  </div>
</div>

<style>
  .sim-phone-stage {
    position: relative;
    display: flex;
    justify-content: center;
    align-items: flex-end;
    align-self: end;
    padding-top: 0.75rem;
    margin-bottom: 0;
  }

  .sim-phone-glow {
    position: absolute;
    width: 19rem;
    height: 19rem;
    top: 0.5rem;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(34, 150, 243, 0.34) 0%, rgba(29, 78, 216, 0.08) 52%, transparent 72%);
    opacity: 0.45;
    transform: scale(0.92);
    transition: opacity 500ms ease, transform 600ms ease;
    pointer-events: none;
  }

  .sim-phone-glow.active {
    opacity: 1;
    transform: scale(1.06);
    animation: glowPulse 3.6s ease-in-out infinite;
  }

  .sim-phone {
    position: relative;
    width: 19.25rem;
    max-width: 100%;
    padding: 0.72rem 0.72rem 0;
    border-radius: 2.6rem 2.6rem 0 0;
    background: #1a1c20;
    box-shadow:
      0 26px 60px -16px rgba(10, 32, 74, 0.45),
      0 0 0 1px rgba(255, 255, 255, 0.16) inset;
  }

  .hw-btn {
    position: absolute;
    left: -4px;
    width: 4px;
    background: #1a1c20;
    border-radius: 2px 0 0 2px;
  }
  .hw-btn-1 { top: 4.5rem; height: 2.2rem; }
  .hw-btn-2 { top: 7.35rem; height: 2.2rem; }

  .sim-screen {
    background: #f3f4f6;
    border-radius: 2rem 2rem 0 0;
    padding: 0.9rem 0 1.4rem;
    overflow: hidden;
    color: #181c22;
    font-family: var(--font-sans, system-ui, -apple-system, sans-serif);
  }

  .st-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0.1rem 1.25rem 1.05rem;
  }

  .st-time {
    font-size: 0.85rem;
    font-weight: 700;
    letter-spacing: -0.02em;
    color: #181c22;
  }

  .st-right {
    display: inline-flex;
    align-items: center;
    gap: 0.32rem;
  }

  .st-5g {
    font-size: 0.65rem;
    font-weight: 800;
    color: #1d4ed8;
    letter-spacing: -0.02em;
    animation: fadePop 260ms ease both;
  }

  .st-signal rect {
    fill: #c8ced8;
    transition: fill 260ms ease;
  }

  .st-signal rect.lit {
    fill: #181c22;
  }

  .sec-label {
    padding: 0 1.25rem 0.55rem;
    font-size: 0.78rem;
    font-weight: 500;
    color: #5b626e;
  }

  .sim-card-group {
    background: #ffffff;
    border-block: 1px solid #e9ecf1;
  }

  .sim-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.95rem 1.25rem;
    border-bottom: 1px solid #f0f2f6;
  }

  .sim-row-left {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    min-width: 0;
  }

  .sim-t-badge {
    width: 28px;
    height: 28px;
    border-radius: 8px;
    overflow: hidden;
    flex-shrink: 0;
    opacity: 0.65;
    transform: scale(0.92);
    transition: opacity 280ms ease, transform 280ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .sim-t-badge.on {
    opacity: 1;
    transform: scale(1);
  }

  .sim-t-badge img {
    width: 100%;
    height: 100%;
    display: block;
  }

  .sim-row-title {
    display: block;
    font-size: 0.98rem;
    font-weight: 700;
    color: #181c22;
    line-height: 1.15;
  }

  .sim-row-sub {
    display: block;
    font-size: 0.7rem;
    color: #727b89;
    margin-top: 0.12rem;
    transition: color 240ms ease;
  }

  .sim-row-sub.on {
    color: #1d4ed8;
    font-weight: 600;
  }

  .ios-toggle {
    position: relative;
    width: 3rem;
    height: 1.75rem;
    border: 0;
    border-radius: 999px;
    padding: 0;
    background: #d1d5db;
    cursor: pointer;
    flex-shrink: 0;
    transition: background-color 300ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 300ms ease;
  }

  .ios-toggle.on {
    background: #1d4ed8;
    box-shadow: 0 4px 12px rgba(29, 78, 216, 0.38);
  }

  .ios-knob {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 1.38rem;
    height: 1.38rem;
    border-radius: 50%;
    background: #ffffff;
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.22);
    transition: transform 300ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .ios-toggle.on .ios-knob {
    transform: translateX(1.24rem);
  }

  .add-plan-row {
    position: relative;
    width: 100%;
    border: 0;
    background: #ffffff;
    padding: 0.92rem 1.25rem;
    display: flex;
    align-items: center;
    gap: 0.7rem;
    font: inherit;
    font-size: 0.92rem;
    font-weight: 600;
    color: #181c22;
    cursor: pointer;
    text-align: left;
    transition: background-color 180ms ease;
  }

  .add-plan-row:hover,
  .add-plan-row.pressed {
    background: #eff6ff;
  }

  .add-plus {
    font-size: 1.35rem;
    font-weight: 400;
    line-height: 1;
    color: #1d4ed8;
  }

  .tap-ring {
    position: absolute;
    left: 1.05rem;
    width: 1.8rem;
    height: 1.8rem;
    border-radius: 50%;
    border: 2px solid #1d4ed8;
    animation: tapRipple 550ms ease-out forwards;
    pointer-events: none;
  }

  @keyframes glowPulse {
    0%, 100% { transform: scale(1.02); opacity: 0.85; }
    50% { transform: scale(1.1); opacity: 1; }
  }

  @keyframes tapRipple {
    0% { transform: scale(0.6); opacity: 0.9; }
    100% { transform: scale(1.9); opacity: 0; }
  }

  @keyframes fadePop {
    from { opacity: 0; transform: scale(0.8); }
    to { opacity: 1; transform: scale(1); }
  }

  @media (max-width: 760px) {
    .sim-phone-stage {
      margin-bottom: 0;
    }
    .sim-phone {
      width: 17.5rem;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .sim-phone-glow.active,
    .tap-ring {
      animation: none !important;
    }
  }
</style>
