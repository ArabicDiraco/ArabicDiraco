<script lang="ts">
  import { page } from '$app/stores';

  // Audience tabs on the left. "For creators" is active on creator pages, "For you" everywhere else.
  const tabs = [
    { label: 'For you', href: '/' },
    { label: 'For creators', href: '/creators' }
  ];
  $: activeTab = $page.url.pathname.startsWith('/creators') ? '/creators' : '/';

  let openPanel: 'trust' | 'lang' | 'orgs' | null = null;
  let selectedLang = 'en';

  const languages = [
    { name: 'English', code: 'en' },
    { name: 'Français', code: 'fr' },
    { name: 'Nederlands', code: 'nl' },
    { name: '한국어', code: 'ko' }
  ];

  function toggle(panel: typeof openPanel) {
    openPanel = openPanel === panel ? null : panel;
  }
</script>

<svelte:window on:click={() => (openPanel = null)} />

<div class="utility-bar">
  <div class="container utility-inner">
    <nav class="utility-left" aria-label="Audience">
      {#each tabs as tab}
        <a href={tab.href} class="tab" class:active={activeTab === tab.href} aria-current={activeTab === tab.href ? 'page' : undefined}>
          {tab.label}
        </a>
      {/each}
    </nav>

    <div class="utility-right">
      <div class="utility-item-wrapper">
        <button
          type="button"
          class="utility-item"
          aria-expanded={openPanel === 'trust'}
          on:click|stopPropagation={() => toggle('trust')}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            <path d="m9 12 2 2 4-4" />
          </svg>
          <span class="item-label">Official W1 website</span>
        </button>
        {#if openPanel === 'trust'}
          <div class="utility-dropdown trust-dropdown" on:mousedown|stopPropagation>
            <div class="trust-info-item">
              <div class="info-title">Official W1 media</div>
              <p class="info-desc">News, podcasts, radio, and audio published through the W1 platform.</p>
            </div>
            <div class="trust-info-item">
              <div class="info-title">Secure connection</div>
              <p class="info-desc">Your session stays on w1.com. Look for https in the address bar.</p>
            </div>
          </div>
        {/if}
      </div>

      <span class="sep" aria-hidden="true"></span>

      <div class="utility-item-wrapper">
        <button
          type="button"
          class="utility-item"
          aria-expanded={openPanel === 'lang'}
          on:click|stopPropagation={() => toggle('lang')}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <circle cx="12" cy="12" r="10" />
            <path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
          </svg>
          {languages.find((l) => l.code === selectedLang)?.name}
        </button>
        {#if openPanel === 'lang'}
          <div class="utility-dropdown lang-dropdown" on:mousedown|stopPropagation>
            {#each languages as lang}
              <button
                type="button"
                class="lang-option"
                class:selected={selectedLang === lang.code}
                on:click={() => {
                  selectedLang = lang.code;
                  openPanel = null;
                }}
              >
                {lang.name}
                {#if selectedLang === lang.code}<span class="lang-check">✓</span>{/if}
              </button>
            {/each}
          </div>
        {/if}
      </div>

      <span class="sep" aria-hidden="true"></span>

      <div class="utility-item-wrapper">
        <button
          type="button"
          class="utility-item"
          aria-expanded={openPanel === 'orgs'}
          on:click|stopPropagation={() => toggle('orgs')}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <rect x="4" y="2" width="16" height="20" rx="2" />
            <path d="M9 22v-4h6v4M8 6h.01M12 6h.01M16 6h.01M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01" />
          </svg>
          Channels
        </button>
        {#if openPanel === 'orgs'}
          <div class="utility-dropdown orgs-dropdown" on:mousedown|stopPropagation>
            <a href="/news" class="org-card" on:click={() => (openPanel = null)}>
              <span class="org-name">News</span>
              <span class="org-desc">Investigative reporting and global headlines.</span>
            </a>
            <a href="/podcasts" class="org-card" on:click={() => (openPanel = null)}>
              <span class="org-name">Podcasts</span>
              <span class="org-desc">Long-form audio from W1 creators.</span>
            </a>
            <a href="/radio" class="org-card" on:click={() => (openPanel = null)}>
              <span class="org-name">Radio</span>
              <span class="org-desc">Live stations streaming around the clock.</span>
            </a>
          </div>
        {/if}
      </div>
    </div>
  </div>
</div>

<style>
  .utility-bar {
    --tab-accent: #b8650a;
    background: #f2f2f2;
    color: #3a3a3a;
    font-size: 12.5px;
    position: relative;
    z-index: 90;
  }

  .utility-inner {
    display: flex;
    justify-content: space-between;
    align-items: stretch;
    gap: 1rem;
    min-height: 42px;
  }

  /* ---- Left: audience tabs ---- */
  .utility-left {
    display: flex;
    align-items: stretch;
    gap: 28px;
    padding-left: 28px;
  }

  .tab {
    position: relative;
    display: flex;
    align-items: center;
    font-size: 12.5px;
    font-weight: 700;
    letter-spacing: 0.02em;
    text-transform: uppercase;
    color: var(--tab-accent);
    text-decoration: none;
    white-space: nowrap;
  }

  .tab:hover {
    color: var(--ink);
  }

  .tab.active {
    color: #1f1f1f;
  }

  /* small notch under the active tab, in the colour of the bar below it */
  .tab.active::after {
    content: '';
    position: absolute;
    left: 50%;
    bottom: 0;
    transform: translateX(-50%);
    border: 7px solid transparent;
    border-bottom-color: var(--navy);
    border-top-width: 0;
  }

  /* ---- Right: icon links with dividers ---- */
  .utility-right {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-left: auto;
    padding-right: 20px;
  }

  .sep {
    width: 1px;
    height: 18px;
    background: #d4d4d4;
  }

  .utility-item-wrapper {
    position: relative;
  }

  .utility-item {
    background: none;
    border: none;
    color: #333;
    font: inherit;
    font-weight: 500;
    display: flex;
    align-items: center;
    gap: 7px;
    cursor: pointer;
    padding: 4px 8px;
    border-radius: 4px;
    white-space: nowrap;
  }

  .utility-item svg {
    width: 17px;
    height: 17px;
    flex-shrink: 0;
    color: #9a9a9a;
  }

  .utility-item:hover,
  .utility-item[aria-expanded='true'] {
    color: var(--ink);
    background: #e7e7e7;
  }

  .utility-item:hover svg,
  .utility-item[aria-expanded='true'] svg {
    color: var(--tab-accent);
  }

  /* phones: tabs and icons only */
  @media (max-width: 640px) {
    .utility-left {
      gap: 18px;
      padding-left: 14px;
    }

    .utility-right {
      gap: 0;
      padding-right: 6px;
    }

    /* hidden on screen, still read out by screen readers */
    .item-label {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
      white-space: nowrap;
    }

    .utility-item {
      font-size: 0;
      padding: 6px;
    }

    .sep {
      display: none;
    }
  }

  .utility-dropdown {
    position: absolute;
    top: calc(100% + 6px);
    right: 0;
    background: #ffffff;
    color: var(--ink);
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.18);
    border-radius: 8px;
    border: 1px solid var(--line);
    min-width: 240px;
    z-index: 100;
    padding: 10px;
  }

  .trust-dropdown {
    min-width: 280px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .info-title {
    font-weight: 700;
    font-size: 13px;
    color: var(--navy-dark);
    margin-bottom: 2px;
  }

  .info-desc {
    font-size: 12px;
    color: var(--text-body);
    line-height: 1.4;
  }

  .lang-option {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    padding: 9px 12px;
    border: none;
    background: none;
    font-size: 14px;
    font-weight: 600;
    color: var(--ink);
    cursor: pointer;
    border-radius: 5px;
    text-align: left;
  }

  .lang-option:hover {
    background: #f1f5f9;
    color: var(--link-blue);
  }

  .lang-option.selected {
    background: #e2e8f0;
    color: var(--navy-dark);
  }

  .lang-check {
    color: var(--green);
  }

  .orgs-dropdown {
    min-width: 280px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .org-card {
    display: block;
    padding: 10px 12px;
    border-radius: 6px;
    text-decoration: none;
  }

  .org-card:hover {
    background: #f8fafc;
  }

  .org-name {
    display: block;
    font-size: 14px;
    font-weight: 700;
    color: var(--link-blue);
    margin-bottom: 2px;
  }

  .org-desc {
    display: block;
    font-size: 12px;
    color: var(--text-body);
    line-height: 1.4;
  }
</style>
