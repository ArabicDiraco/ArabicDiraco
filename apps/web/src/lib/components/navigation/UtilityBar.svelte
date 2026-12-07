<script lang="ts">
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
    <div class="utility-left">
      <svg class="trust-badge" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        <path d="m9 12 2 2 4-4" />
      </svg>
      <span class="trust-title">An official website of Arabic Diraco</span>
      <div class="utility-item-wrapper">
        <button
          type="button"
          class="how-btn"
          aria-expanded={openPanel === 'trust'}
          on:click|stopPropagation={() => toggle('trust')}
        >
          Here's how you know
        </button>
        {#if openPanel === 'trust'}
          <div class="utility-dropdown trust-dropdown" on:mousedown|stopPropagation>
            <div class="trust-info-item">
              <div class="info-title">Official Arabic Diraco media</div>
              <p class="info-desc">News, podcasts, radio, and audio published through the Arabic Diraco platform.</p>
            </div>
            <div class="trust-info-item">
              <div class="info-title">Secure connection</div>
              <p class="info-desc">Your session stays on diraco.com. Look for https in the address bar.</p>
            </div>
          </div>
        {/if}
      </div>
    </div>

    <div class="utility-right">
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
          <span class="caret" aria-hidden="true">▾</span>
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
          <span class="caret" aria-hidden="true">▾</span>
        </button>
        {#if openPanel === 'orgs'}
          <div class="utility-dropdown orgs-dropdown" on:mousedown|stopPropagation>
            <a href="/news" class="org-card" on:click={() => (openPanel = null)}>
              <span class="org-name">News</span>
              <span class="org-desc">Investigative reporting and global headlines.</span>
            </a>
            <a href="/podcasts" class="org-card" on:click={() => (openPanel = null)}>
              <span class="org-name">Podcasts</span>
              <span class="org-desc">Long-form audio from Arabic Diraco creators.</span>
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
    background: #ffffff;
    color: var(--text-body);
    font-size: 13.5px;
    position: relative;
    z-index: 90;
    border-bottom: 1px solid var(--line);
  }

  .utility-inner {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
    padding-top: 8px;
    padding-bottom: 8px;
    flex-wrap: wrap;
  }

  .utility-left {
    display: flex;
    align-items: center;
    gap: 10px;
    color: var(--text-body);
  }

  .trust-badge {
    width: 18px;
    height: 18px;
    flex-shrink: 0;
    color: var(--navy-dark);
  }

  .trust-title {
    white-space: nowrap;
  }

  @media (max-width: 640px) {
    .trust-title {
      display: none;
    }
  }

  .how-btn {
    background: none;
    border: none;
    color: var(--link-blue);
    text-decoration: underline;
    font-weight: 600;
    font: inherit;
    cursor: pointer;
    padding: 2px 6px;
    border-radius: 4px;
    white-space: nowrap;
  }

  .how-btn:hover,
  .how-btn[aria-expanded='true'] {
    background: #f1f5f9;
  }

  .utility-right {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-left: auto;
  }

  .utility-item-wrapper {
    position: relative;
  }

  .utility-item {
    background: none;
    border: none;
    color: var(--ink);
    font: inherit;
    font-weight: 500;
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
    padding: 4px 8px;
    border-radius: 4px;
    white-space: nowrap;
  }

  .utility-item svg {
    width: 16px;
    height: 16px;
    flex-shrink: 0;
  }

  .utility-item:hover,
  .utility-item[aria-expanded='true'] {
    background: #f1f5f9;
    color: var(--link-blue);
  }

  .caret {
    font-size: 11px;
    opacity: 0.7;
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
    left: 0;
    right: auto;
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
