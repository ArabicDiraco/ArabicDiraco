<script lang="ts">
  import { goto, invalidateAll } from '$app/navigation';
  import type { PageData } from './$types';
  import { connectWalletConnect } from '$lib/walletAuth';

  export let data: PageData;

  $: siteName = data.site?.name || 'CrypterChat';
  $: hero = data.globals.hero;
  $: stats = data.globals.stats;
  $: cta = data.globals.cta;
  $: latestBlog = data.latestBlog || [];

  let walletBusy = false;

  async function handleHeroConnect() {
    if (walletBusy) return;
    walletBusy = true;
    try {
      const addr = await connectWalletConnect();
      if (addr) {
        await invalidateAll();
        goto('/api/key');
      }
    } catch {
      // WalletConnect modal handles cancellation
    } finally {
      walletBusy = false;
    }
  }
</script>

<svelte:head>
  <title>{siteName} — Own Your Conversations</title>
  <meta
    name="description"
    content="Private, end-to-end encrypted messaging on your own server with verifiable zero-plaintext commitments on CDCI X11."
  />
</svelte:head>

<div class="cc-home">
  <!-- 1. FULL-BLEED DIRACO SKY HERO + OFFICIAL CRYPTERCHAT APP IMAGE -->
  <section class="cc-sky-hero" aria-labelledby="cc-hero-heading">
    <div class="cc-wrap cc-hero-grid">
      <div class="cc-hero-copy">
        <p class="ad-kicker">{hero.eyebrow || 'QR-codes & Verified Identity'}</p>
        <h1 id="cc-hero-heading" class="cc-hero-h1">
          {#each (hero.title || 'Own Your\nConversations.\nYour Server.\nYour Rules.').split('\n') as line, idx}
            {#if idx > 0}<br />{/if}{line}
          {/each}
        </h1>
        <p class="cc-hero-lead">
          {hero.description ||
            'Connect with people you meet in real life by scanning their CrypterChat QR code or sharing yours. Private, end-to-end encrypted, and running on your own server.'}
        </p>

        <div class="cc-hero-actions">
          {#if data.user}
            <a href="/api/key" class="ad-btn">Open Server Hub</a>
          {:else}
            <button type="button" class="ad-btn" disabled={walletBusy} on:click={handleHeroConnect}>
              {walletBusy ? 'Opening WalletConnect…' : 'Connect Wallet'}
            </button>
          {/if}
          <a href="/explorer" class="ad-btn ad-btn--fill">Open Explorer</a>
        </div>

        <div class="cc-app-row">
          <a href={hero.appStoreUrl || '/docs#connect-app'} class="cc-app-link">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.33c.64-.78 1.08-1.86.96-2.94-.93.04-2.06.62-2.72 1.4-.58.68-1.1 1.79-.96 2.84 1.04.08 2.09-.52 2.72-1.3Z" />
            </svg>
            <span>App Store</span>
          </a>
          <span class="cc-dot-sep" aria-hidden="true">·</span>
          <a href={hero.googlePlayUrl || '/docs#connect-app'} class="cc-app-link">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <polygon points="5 3 19 12 5 21 5 3" />
            </svg>
            <span>Google Play</span>
          </a>
          <span class="cc-dot-sep" aria-hidden="true">·</span>
          <a href="/server" class="cc-app-link">Self-host a server</a>
        </div>
      </div>

      <div class="cc-hero-art" aria-hidden="true">
        <div class="cc-grid-lines">
          <span class="gl gl-1"></span>
          <span class="gl gl-2"></span>
          <span class="gl gl-3"></span>
          <span class="gl gl-4"></span>
          <span class="gl gl-5"></span>
          <span class="gl gl-6"></span>
        </div>

        <div class="cc-hero-phone">
          <div class="cc-ios-screen">
            <div class="cc-ios-head">
              <div class="cc-ios-status">
                <span>9:41</span>
                <span class="cc-ios-island"></span>
                <span>5G · 100%</span>
              </div>
              <div class="cc-ios-greet">
                <span class="cc-ios-avatar">AW</span>
                <div>
                  <div class="cc-ios-hello">CrypterChat</div>
                  <div class="cc-ios-user">Alex Walker</div>
                </div>
                <span class="cc-ios-bell">2</span>
              </div>
              <div class="cc-ios-status-lbl">Encrypted relay status</div>
              <div class="cc-ios-status-val">DXB-01 · Active</div>
              <div class="cc-ios-pill-note">Curve25519 · AES-256-GCM · Zero plaintext</div>
              <div class="cc-ios-head-btns">
                <span class="cc-ios-btn-dark">New chat</span>
                <span class="cc-ios-btn-white">My QR</span>
                <span class="cc-ios-btn-dot">•••</span>
              </div>
            </div>

            <div class="cc-ios-sheet">
              <div class="cc-ios-sec">Quick actions</div>
              <div class="cc-ios-qrow">
                <div class="cc-ios-qitem"><span class="cc-ios-qico">QR</span><small>Scan</small></div>
                <div class="cc-ios-qitem"><span class="cc-ios-qico">100</span><small>Files</small></div>
                <div class="cc-ios-qitem"><span class="cc-ios-qico">KEY</span><small>Verify</small></div>
                <div class="cc-ios-qitem"><span class="cc-ios-qico">SRV</span><small>Node</small></div>
              </div>

              <div class="cc-ios-sec" style="margin-top: 14px;">Recent encrypted threads</div>
              <div class="cc-ios-threads">
                <div class="cc-ios-thread">
                  <span class="cc-ios-tavatar t-blue">NH</span>
                  <div class="cc-ios-tbody">
                    <strong>Nadia Haddad</strong>
                    <span>Q4_Briefing.pdf · 24.8 MB</span>
                  </div>
                  <small>19:52</small>
                </div>
                <div class="cc-ios-thread">
                  <span class="cc-ios-tavatar t-green">DK</span>
                  <div class="cc-ios-tbody">
                    <strong>Dubai Ops Node</strong>
                    <span>Batch #1042 anchored on CDCI</span>
                  </div>
                  <small>19:41</small>
                </div>
                <div class="cc-ios-thread">
                  <span class="cc-ios-tavatar t-ink">MK</span>
                  <div class="cc-ios-tbody">
                    <strong>Mina Khalil</strong>
                    <span>QR fingerprint verified</span>
                  </div>
                  <small>18:15</small>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- 2. THREE CLEAN DIRACO FEATURE CARDS -->
  <section class="cc-section">
    <div class="cc-wrap">
      <div class="cc-three-grid">
        <a href="/privacy" class="ad-card cc-item-card">
          <span class="ad-kicker">End-to-end encryption</span>
          <h2>Private on your device</h2>
          <p>
            Messages and files up to 100 MB are encrypted locally with Curve25519 and AES-256-GCM. Plaintext never reaches any server.
          </p>
          <span class="cc-card-link">Privacy contract →</span>
        </a>

        <a href="/server" class="ad-card cc-item-card">
          <span class="ad-kicker">Your own server</span>
          <h2>Self-hosted blind relays</h2>
          <p>
            Run CrypterChat on your own VPS with HTTPS REST, WSS WebSockets, scoped API keys, IP allowlists, and ephemeral queues wiped after delivery.
          </p>
          <span class="cc-card-link">Own Server Setup →</span>
        </a>

        <a href="/explorer" class="ad-card cc-item-card">
          <span class="ad-kicker">ChatScan · CDCI X11</span>
          <h2>Verifiable delivery proofs</h2>
          <p>
            Inspect cryptographic message commitments and CDCI X11 blocks on the public explorer without exposing sender, recipient, or text.
          </p>
          <span class="cc-card-link">Open Explorer →</span>
        </a>
      </div>
    </div>
  </section>

  <!-- 3. SELF-HOSTED SERVER SPLIT + OFFICIAL PROOF OF WORK ART -->
  <section class="cc-section">
    <div class="cc-wrap">
      <div class="cc-split-band">
        <div class="cc-split-copy">
          <p class="ad-kicker">Self-hosted infrastructure</p>
          <h2>Run your own private chat server.</h2>
          <p>
            Deploy a private CrypterChat node in minutes, manage API keys with WalletConnect, and connect the iOS and Android apps directly to your own domain.
          </p>
          <div class="cc-split-actions">
            <a href="/server" class="ad-btn">Deploy Your Server</a>
            <a href="/docs" class="ad-btn ad-btn--white">View Documentation</a>
          </div>
        </div>
        <div class="cc-split-art">
          <img
            src="/proofofwork.svg"
            alt="CrypterChat Proof of Work"
            class="cc-pow-img"
          />
        </div>
      </div>
    </div>
  </section>

  <!-- 4. STATS ROW (Diraco neutral --ad-band) -->
  {#if stats && stats.length > 0}
    <section class="cc-section cc-section--tight">
      <div class="cc-wrap">
        <div class="cc-stats-strip">
          {#each stats as stat}
            <div class="cc-stat-cell">
              <div class="cc-stat-num">{stat.number}</div>
              <div class="cc-stat-lbl">{stat.label}</div>
            </div>
          {/each}
        </div>
      </div>
    </section>
  {/if}

  <!-- 5. WHO USES CRYPTERCHAT (Diraco Admin Case Studies) -->
  <section class="cc-section">
    <div class="cc-wrap">
      <div class="cc-sec-head">
        <div>
          <p class="ad-kicker">Deployments</p>
          <h2 class="cc-sec-title">Who uses CrypterChat</h2>
        </div>
        <a href="/community" class="ad-btn ad-btn--fill">Community</a>
      </div>

      <div class="cc-three-grid">
        {#each data.caseStudies as cs}
          <a href={`/Who/document/${cs.id}`} class="ad-card cc-item-card">
            <span class="ad-kicker">{cs.name}</span>
            <h3>{cs.title}</h3>
            <p class:italic={cs.isQuote}>{cs.body}</p>
            <span class="cc-card-link">{cs.linkText || 'Read case study'} →</span>
          </a>
        {/each}
      </div>
    </div>
  </section>

  <!-- 6. LATEST BLOG POSTS (Diraco Admin Blog) -->
  {#if latestBlog.length > 0}
    <section class="cc-section">
      <div class="cc-wrap">
        <div class="cc-sec-head">
          <div>
            <p class="ad-kicker">Updates</p>
            <h2 class="cc-sec-title">Latest from the blog</h2>
          </div>
          <a href="/blog" class="ad-btn ad-btn--fill">All articles</a>
        </div>

        <div class="cc-three-grid">
          {#each latestBlog as post}
            <a href={`/blog/${post.slug}`} class="ad-card cc-item-card">
              <div class="cc-blog-meta">
                <span class="cc-tag">{post.tag}</span>
                <span>{new Date(post.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
              </div>
              <h3>{post.title}</h3>
              <p>{post.excerpt}</p>
              <span class="cc-card-link">Read article →</span>
            </a>
          {/each}
        </div>
      </div>
    </section>
  {/if}

  <!-- 7. DIRACO CLOSING BAND -->
  <section class="cc-section cc-section--last">
    <div class="cc-wrap">
      <div class="cc-closing-band">
        <p class="ad-kicker">Get started</p>
        <h2>{cta.title || 'Take back control of your messaging.'}</h2>
        <p>
          {cta.body ||
            'Deploy your own private CrypterChat server, provision API keys, and inspect live zero-plaintext proofs on ChatScan.'}
        </p>
        <div class="cc-closing-actions">
          <a href={cta.primaryBtnUrl || '/server'} class="ad-btn">
            {cta.primaryBtnText || 'Configure Your Server'}
          </a>
          <a href={cta.secondaryBtnUrl || '/docs'} class="ad-btn ad-btn--white">
            {cta.secondaryBtnText || 'Read Documentation'}
          </a>
        </div>
      </div>
    </div>
  </section>
</div>

<style>
  .cc-home {
    background: var(--bg, #ffffff);
    color: var(--ad-ink, #121417);
  }

  .cc-wrap {
    width: 100%;
    max-width: 1120px;
    margin: 0 auto;
    padding-inline: 1.75rem;
  }

  .ad-kicker {
    margin: 0;
    font-size: 0.6875rem;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--ad-muted, #6b7079);
  }

  .ad-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.45rem;
    min-height: 42px;
    padding: 0 1.2rem;
    border-radius: 12px;
    border: none;
    background: var(--ad-ink, #121417);
    color: #ffffff;
    font-family: var(--font-sans);
    font-size: 0.875rem;
    font-weight: 600;
    text-decoration: none;
    transition: background-color 0.14s ease;
    cursor: pointer;
    white-space: nowrap;
  }

  .ad-btn:hover {
    background: #2a2e35;
  }

  .ad-btn:disabled {
    opacity: 0.65;
    cursor: wait;
  }

  .ad-btn--fill {
    background: var(--ad-fill, #f4f4f6);
    color: var(--ad-ink, #121417);
  }

  .ad-btn--fill:hover {
    background: var(--ad-fill-hover, #ebebef);
  }

  .ad-btn--white {
    background: #ffffff;
    color: var(--ad-ink, #121417);
  }

  .ad-btn--white:hover {
    background: var(--ad-fill-hover, #ebebef);
  }

  :global(html.dark) .ad-btn {
    background: #ffffff;
    color: #121417;
  }

  :global(html.dark) .ad-btn:hover {
    background: #e2e8f0;
  }

  :global(html.dark) .ad-btn--fill,
  :global(html.dark) .ad-btn--white {
    background: #131d31;
    color: #e2e8f0;
  }

  :global(html.dark) .ad-btn--fill:hover,
  :global(html.dark) .ad-btn--white:hover {
    background: #1e293b;
  }

  .ad-card {
    background: #ffffff;
    border: 1px solid var(--ad-card-line, #eeeef1);
    border-radius: 16px;
    box-shadow: var(--shadow-md);
    transition: box-shadow 0.18s ease, transform 0.18s ease;
  }

  :global(html.dark) .ad-card {
    background: #0d1526;
    border-color: #1e293b;
    box-shadow: none;
  }

  /* ── 1. DIRACO SKY HERO ── */
  .cc-sky-hero {
    padding: 2.5rem 0 0;
    border-bottom: 1px solid var(--ad-line, #ebecef);
    background:
      linear-gradient(180deg, rgba(255, 255, 255, 0) 0%, rgba(255, 255, 255, 0.55) 75%, #ffffff 100%),
      var(--sky-wide);
    animation: cc-sky-drift 60s ease-in-out infinite alternate;
    overflow: hidden;
  }

  .cc-hero-copy {
    padding-bottom: 3rem;
  }

  @keyframes cc-sky-drift {
    from {
      background-position: 0 0, 0% 0%;
    }
    to {
      background-position: 0 0, 100% 0%;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .cc-sky-hero {
      animation: none;
    }
  }

  :global(html.dark) .cc-sky-hero {
    background:
      linear-gradient(180deg, rgba(9, 15, 29, 0.45) 0%, #070c18 100%),
      linear-gradient(90deg, #0d1b36, #141934, #1e1626);
    animation: none;
  }

  .cc-hero-grid {
    display: grid;
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
    gap: 2.75rem;
    align-items: center;
  }

  .cc-hero-h1 {
    margin: 0.75rem 0 0;
    font-family: var(--font-heading, 'Plus Jakarta Sans', sans-serif);
    font-size: clamp(2.4rem, 4.5vw, 3.55rem);
    font-weight: 800;
    line-height: 1.05;
    letter-spacing: -0.025em;
    color: var(--ad-ink, #121417);
  }

  :global(html.dark) .cc-hero-h1 {
    color: #f8fafc;
  }

  .cc-hero-lead {
    margin: 1.15rem 0 0;
    max-width: 33rem;
    font-size: 1rem;
    line-height: 1.62;
    color: var(--ad-text, #1d2026);
  }

  :global(html.dark) .cc-hero-lead {
    color: #cbd5e1;
  }

  .cc-hero-actions {
    margin-top: 1.6rem;
    display: flex;
    flex-wrap: wrap;
    gap: 0.65rem;
  }

  .cc-app-row {
    margin-top: 1.25rem;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.55rem;
    font-size: 0.84rem;
    color: var(--ad-muted, #6b7079);
  }

  .cc-app-link {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    color: var(--ad-text, #1d2026);
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 3px;
    text-decoration-color: rgba(18, 20, 23, 0.28);
  }

  .cc-app-link:hover {
    color: var(--ad-palm, #4d74a4);
    text-decoration-color: var(--ad-palm, #4d74a4);
  }

  :global(html.dark) .cc-app-link {
    color: #e2e8f0;
    text-decoration-color: rgba(226, 232, 240, 0.35);
  }

  .cc-dot-sep {
    opacity: 0.45;
  }

  .cc-hero-art {
    position: relative;
    align-self: stretch;
    display: flex;
    justify-content: center;
    align-items: flex-end;
    padding-top: 1.5rem;
  }

  .cc-grid-lines {
    position: absolute;
    inset: 0.75rem -1rem 0;
    pointer-events: none;
  }

  .gl {
    position: absolute;
    border: 1px dashed #d4d6dc;
    border-radius: 2px;
  }

  :global(html.dark) .gl {
    border-color: rgba(148, 163, 184, 0.18);
  }

  .gl-1 { left: 0; top: 0; width: 34%; height: 34%; }
  .gl-2 { left: 14%; top: 18%; width: 30%; height: 40%; border-radius: 50%; }
  .gl-3 { right: 0; top: 6%; width: 28%; height: 30%; }
  .gl-4 { left: 4%; top: 52%; width: 40%; height: 30%; }
  .gl-5 { right: 6%; top: 44%; width: 26%; height: 40%; }
  .gl-6 { right: 18%; top: 22%; width: 22%; height: 22%; border-radius: 50%; }

  .cc-hero-phone {
    position: relative;
    z-index: 2;
    width: 19.25rem;
    height: 30rem;
    overflow: hidden;
    margin-bottom: -1px;
    border-radius: 36px 36px 0 0;
    background: #ffffff;
    box-shadow: 0 20px 48px rgba(16, 18, 24, 0.14), 0 0 0 1px rgba(16, 18, 24, 0.08);
  }

  .cc-ios-screen {
    height: 100%;
    display: flex;
    flex-direction: column;
    background: #ffffff;
    color: #121417;
    font-family: var(--font-sans);
  }

  .cc-ios-head {
    background: linear-gradient(155deg, #2b54a8 0%, #3d63b8 100%);
    color: #ffffff;
    padding: 12px 16px 18px;
  }

  .cc-ios-status {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 10.5px;
    font-weight: 700;
    margin-bottom: 14px;
    opacity: 0.95;
  }

  .cc-ios-island {
    width: 64px;
    height: 16px;
    border-radius: 999px;
    background: rgba(11, 18, 32, 0.45);
  }

  .cc-ios-greet {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 14px;
  }

  .cc-ios-avatar {
    width: 30px;
    height: 30px;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.22);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 11px;
    font-weight: 700;
    flex-shrink: 0;
  }

  .cc-ios-hello {
    font-size: 10px;
    opacity: 0.8;
  }

  .cc-ios-user {
    font-size: 12.5px;
    font-weight: 700;
    line-height: 1.2;
  }

  .cc-ios-bell {
    margin-left: auto;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.2);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 10.5px;
    font-weight: 700;
  }

  .cc-ios-status-lbl {
    font-size: 10px;
    opacity: 0.82;
  }

  .cc-ios-status-val {
    font-family: var(--font-heading, 'Plus Jakarta Sans', sans-serif);
    font-size: 20px;
    font-weight: 800;
    letter-spacing: -0.02em;
    margin: 2px 0 8px;
  }

  .cc-ios-pill-note {
    display: inline-block;
    padding: 4px 10px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.16);
    font-size: 9.5px;
    font-weight: 600;
    margin-bottom: 12px;
  }

  .cc-ios-head-btns {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .cc-ios-btn-dark {
    padding: 6px 13px;
    border-radius: 999px;
    background: #121417;
    color: #ffffff;
    font-size: 10.5px;
    font-weight: 700;
  }

  .cc-ios-btn-white {
    padding: 6px 13px;
    border-radius: 999px;
    background: #ffffff;
    color: #121417;
    font-size: 10.5px;
    font-weight: 700;
  }

  .cc-ios-btn-dot {
    padding: 6px 10px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.18);
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 1px;
  }

  .cc-ios-sheet {
    flex: 1;
    background: #ffffff;
    padding: 14px 16px;
  }

  .cc-ios-sec {
    font-size: 9.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: #6b7079;
    margin-bottom: 10px;
  }

  .cc-ios-qrow {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
    text-align: center;
  }

  .cc-ios-qitem {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }

  .cc-ios-qitem small {
    font-size: 10px;
    color: #6b7079;
    font-weight: 600;
  }

  .cc-ios-qico {
    width: 38px;
    height: 38px;
    border-radius: 50%;
    background: #f1f2f6;
    color: #121417;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 10px;
    font-weight: 800;
  }

  .cc-ios-threads {
    display: grid;
    gap: 10px;
  }

  .cc-ios-thread {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .cc-ios-tavatar {
    width: 30px;
    height: 30px;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 10px;
    font-weight: 800;
    flex-shrink: 0;
  }

  .cc-ios-tavatar.t-blue { background: #e8f0fe; color: #264b96; }
  .cc-ios-tavatar.t-green { background: #e9f5ee; color: #2e7d4f; }
  .cc-ios-tavatar.t-ink { background: #f1f2f6; color: #121417; }

  .cc-ios-tbody {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }

  .cc-ios-tbody strong {
    font-size: 11.5px;
    font-weight: 700;
    color: #121417;
  }

  .cc-ios-tbody span {
    font-size: 10px;
    color: #6b7079;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .cc-ios-thread small {
    font-size: 9.5px;
    color: #8b919c;
    font-variant-numeric: tabular-nums;
  }

  /* ── SECTIONS ── */
  .cc-section {
    padding: 2.5rem 0;
  }

  .cc-section--tight {
    padding: 1.25rem 0 2.5rem;
  }

  .cc-section--last {
    padding-bottom: 4.5rem;
  }

  .cc-sec-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    gap: 1.25rem;
    flex-wrap: wrap;
    margin-bottom: 1.35rem;
  }

  .cc-sec-title {
    margin: 0.3rem 0 0;
    font-family: var(--font-heading, 'Plus Jakarta Sans', sans-serif);
    font-size: clamp(1.45rem, 2.5vw, 1.9rem);
    font-weight: 800;
    letter-spacing: -0.02em;
    color: var(--ad-ink, #121417);
  }

  :global(html.dark) .cc-sec-title {
    color: #f8fafc;
  }

  /* ── 3-COLUMN CARDS ── */
  .cc-three-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.15rem;
  }

  .cc-item-card {
    padding: 1.5rem;
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
    text-decoration: none;
    color: inherit;
  }

  .cc-item-card:hover {
    box-shadow: var(--shadow-lg);
    transform: translateY(-2px);
  }

  .cc-item-card h2,
  .cc-item-card h3 {
    margin: 0;
    font-family: var(--font-heading, 'Plus Jakarta Sans', sans-serif);
    font-size: 1.1rem;
    font-weight: 700;
    line-height: 1.35;
    letter-spacing: -0.015em;
  }

  .cc-item-card p {
    margin: 0;
    font-size: 0.9rem;
    line-height: 1.6;
    color: var(--ad-muted, #6b7079);
    flex: 1;
  }

  .cc-item-card p.italic {
    font-style: italic;
  }

  .cc-card-link {
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--ad-palm, #4d74a4);
    margin-top: 0.25rem;
  }

  :global(html.dark) .cc-card-link {
    color: #93c5fd;
  }

  .cc-blog-meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    font-size: 0.75rem;
    color: var(--ad-muted, #6b7079);
  }

  .cc-tag {
    display: inline-flex;
    align-items: center;
    padding: 2px 9px;
    border-radius: 999px;
    background: var(--ad-fill, #f4f4f6);
    color: var(--ad-text, #1d2026);
    font-size: 0.72rem;
    font-weight: 600;
  }

  :global(html.dark) .cc-tag {
    background: #1e293b;
    color: #e2e8f0;
  }

  /* ── 3. SELF-HOSTED SPLIT BAND ── */
  .cc-split-band {
    padding: 2.5rem;
    border-radius: 18px;
    background: var(--ad-band, #f5f5f7);
    display: grid;
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
    gap: 2.5rem;
    align-items: center;
  }

  :global(html.dark) .cc-split-band {
    background: #0d1526;
    border: 1px solid #1e293b;
  }

  .cc-split-copy h2 {
    margin: 0.45rem 0 0;
    font-family: var(--font-heading, 'Plus Jakarta Sans', sans-serif);
    font-size: clamp(1.65rem, 2.8vw, 2.2rem);
    font-weight: 800;
    line-height: 1.12;
    letter-spacing: -0.02em;
  }

  .cc-split-copy p:not(.ad-kicker) {
    margin: 0.85rem 0 0;
    font-size: 0.96rem;
    line-height: 1.65;
    color: var(--ad-muted, #6b7079);
    max-width: 32rem;
  }

  .cc-split-actions {
    margin-top: 1.4rem;
    display: flex;
    flex-wrap: wrap;
    gap: 0.65rem;
  }

  .cc-split-art {
    display: flex;
    justify-content: center;
    align-items: center;
  }

  .cc-pow-img {
    width: 100%;
    max-width: 420px;
    height: auto;
    display: block;
  }

  /* ── 4. STATS ROW ── */
  .cc-stats-strip {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 1rem;
    padding: 1.75rem 2rem;
    border-radius: 16px;
    border: 1px solid var(--ad-card-line, #eeeef1);
    background: #ffffff;
    box-shadow: var(--shadow-md);
  }

  :global(html.dark) .cc-stats-strip {
    background: #0d1526;
    border-color: #1e293b;
    box-shadow: none;
  }

  .cc-stat-cell {
    text-align: center;
    display: grid;
    gap: 0.25rem;
  }

  .cc-stat-num {
    font-family: var(--font-heading, 'Plus Jakarta Sans', sans-serif);
    font-size: 1.85rem;
    font-weight: 800;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.025em;
    color: var(--ad-ink, #121417);
  }

  :global(html.dark) .cc-stat-num {
    color: #f8fafc;
  }

  .cc-stat-lbl {
    font-size: 0.82rem;
    color: var(--ad-muted, #6b7079);
    font-weight: 500;
  }

  /* ── 7. CLOSING BAND ── */
  .cc-closing-band {
    padding: 3rem 2rem;
    border-radius: 18px;
    background: var(--ad-band, #f5f5f7);
    text-align: center;
    display: grid;
    justify-items: center;
    gap: 0.75rem;
  }

  :global(html.dark) .cc-closing-band {
    background: #0d1526;
    border: 1px solid #1e293b;
  }

  .cc-closing-band h2 {
    margin: 0;
    font-family: var(--font-heading, 'Plus Jakarta Sans', sans-serif);
    font-size: clamp(1.65rem, 3vw, 2.25rem);
    font-weight: 800;
    letter-spacing: -0.025em;
    max-width: 24ch;
  }

  .cc-closing-band p:not(.ad-kicker) {
    margin: 0;
    max-width: 36rem;
    font-size: 0.95rem;
    line-height: 1.6;
    color: var(--ad-muted, #6b7079);
  }

  .cc-closing-actions {
    margin-top: 0.65rem;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.65rem;
  }

  /* ── RESPONSIVE (DESIGN.md Mobile <= 640px) ── */
  @media (max-width: 960px) {
    .cc-hero-grid,
    .cc-three-grid,
    .cc-split-band {
      grid-template-columns: 1fr;
    }

    .cc-stats-strip {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1.25rem;
    }
  }

  @media (max-width: 640px) {
    .cc-wrap {
      padding-inline: 1.25rem;
    }

    .cc-sky-hero {
      padding: 2rem 0 0;
    }

    .cc-hero-copy {
      padding-bottom: 1.25rem;
    }

    .cc-hero-phone {
      width: 17.5rem;
      height: 24.5rem;
    }

    .cc-split-band,
    .cc-closing-band {
      margin-inline: -1.25rem;
      border-radius: 0;
      border-inline: none;
      padding-inline: 1.25rem;
    }
  }
</style>
