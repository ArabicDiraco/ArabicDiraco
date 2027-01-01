<script lang="ts">
  import type { Site } from '@arabicdiraco/sdk';
  import type { CrypterGlobals } from '$lib/server/crypterStore';

  export let site: Site | null = null;
  export let globals: CrypterGlobals | null = null;
  export let diracoUrl = '';

  const year = new Date().getFullYear();
  $: siteName = site?.name || 'CrypterChat';
  $: logoSrc = site?.logoUrl || '/crypterchat.svg';
  $: githubUrl = globals?.githubUrl || 'https://github.com/crypterchat/WebApp';
  $: cmsFooterLinks = Array.isArray(site?.footerLinks) ? site.footerLinks : [];

  const columns = [
    {
      title: 'Documentation',
      links: [
        { label: 'Self-Hosted Server Guide', href: '/docs' },
        { label: 'Docu (/docs/cc/1)', href: '/docs/cc/1' },
        { label: 'CDCI X11 Explorer', href: '/explorer' },
        { label: 'CCDATAJS Protocol', href: '/docs/cc/5' }
      ]
    },
    {
      title: 'Platform',
      links: [
        { label: 'Community', href: '/community' },
        { label: 'Blog & Releases', href: '/blog' },
        { label: 'Server Hub & API Keys', href: '/api/key' },
        { label: 'Own Server Setup', href: '/server' }
      ]
    },
    {
      title: 'Telemetry & Account',
      links: [
        { label: 'ChatScan Telemetry', href: '/chatscan' },
        { label: 'Zero-Plaintext Privacy', href: '/privacy' },
        { label: 'WalletConnect Login', href: '/login' },
        { label: 'API Health & llms.txt', href: '/llms.txt' }
      ]
    },
    {
      title: 'Ecosystem',
      links: [
        { label: 'Arabic Diraco', href: diracoUrl || 'http://localhost:3000', external: true },
        { label: 'CrypterChat GitHub', href: githubUrl, external: true },
        { label: 'CrypterChain Contracts', href: '/docs/cc/4' }
      ]
    }
  ];
</script>

<footer class="premium-footer">
  <div class="premium-footer-inner">
    <div class="pf-top">
      <div>
        <a href="/" class="logo" aria-label={siteName}>
          <img src={logoSrc} alt={siteName} style="height: 26px;" />
        </a>
        <p class="pf-brand-desc">
          {site?.footerText ||
            'CrypterChat is an end-to-end encrypted messaging & decentralized developer platform built for real privacy and server ownership.'}
        </p>
      </div>

      <div class="pf-social">
        <span class="pf-social-label">Follow CrypterChat</span>
        <div class="pf-social-links">
          <a href={githubUrl} target="_blank" rel="noopener noreferrer">GitHub</a>
          {#if globals?.npmUrl}
            <a href={globals.npmUrl} target="_blank" rel="noopener noreferrer">npm</a>
          {/if}
          {#if diracoUrl}
            <a href={diracoUrl} target="_blank" rel="noopener noreferrer">Arabic Diraco</a>
          {/if}
          {#each cmsFooterLinks as item}
            <a href={item.href}>{item.label}</a>
          {/each}
        </div>
      </div>
    </div>

    <div class="pf-columns">
      {#each columns as col}
        <div class="pf-col">
          <h3 class="pf-col-title">{col.title}</h3>
          <ul class="pf-col-links">
            {#each col.links as link}
              <li>
                {#if link.external}
                  <a href={link.href} target="_blank" rel="noopener noreferrer">{link.label}</a>
                {:else}
                  <a href={link.href}>{link.label}</a>
                {/if}
              </li>
            {/each}
          </ul>
        </div>
      {/each}
    </div>

    <div class="pf-bottom">
      <div class="pf-bottom-main">
        <div class="pf-copyright">
          © {year} Arabic Diraco Inc | Arabic Diraco L.L.C S.O.C | CrypterChat
        </div>
        <div class="pf-legal-links">
          <a href="/privacy">Privacy Contract</a>
          <span class="pf-divider">|</span>
          <a href="/docs">Server Guide</a>
          <span class="pf-divider">|</span>
          <a href="/explorer">Explorer</a>
          <span class="pf-divider">|</span>
          <a href="/community">Community</a>
        </div>
      </div>
      <div class="pf-locale">
        <span>United Arab Emirates</span>
      </div>
    </div>
  </div>
</footer>
