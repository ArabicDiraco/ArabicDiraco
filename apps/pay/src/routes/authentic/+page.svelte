<script lang="ts">
  import AuthenticShot from '$lib/components/authentic/AuthenticShot.svelte';
  import AuthenticFeature from '$lib/components/authentic/AuthenticFeature.svelte';
  import { AUTHENTIC_SCREENS } from '$lib/authentic';
</script>

<svelte:head>
  <title>AUTHENTIC — Security, approvals and identity | Diraco Pay</title>
  <meta name="description" content="AUTHENTIC is the iOS authenticator, login approval, identity verification, EU Wallet and government browser app for Arabic Diraco and Diraco Pay." />
</svelte:head>

<section class="split-hero">
  <div>
    <p class="kicker">AUTHENTIC by Verificatie.nl · Arabic Diraco</p>
    <h1>Security, approvals and identity in one app.</h1>
    <p class="lead">
      AUTHENTIC protects your DIRACO sign-ins, payment approvals, two-step codes, EU Digital Identity documents and government logins from one iOS app.
    </p>
    <ul class="checks">
      <li>Two-step codes kept in your iOS Keychain, never synced</li>
      <li>Login and payment approvals signed by the Secure Enclave</li>
      <li>On-device identity scan, EU Wallet and private government browser</li>
    </ul>
    <div class="actions">
      <a href="/authentic/how-it-works" class="btn btn--big">How it works</a>
      <a href="/authentic/approvals" class="btn btn--secondary btn--big">Login & Approvals</a>
    </div>
  </div>
  <AuthenticShot
    src="/authentic/01-home.png"
    alt="AUTHENTIC Home screen showing 75% security score, Scan QR, Add account and Quick actions"
    label="Security score & quick actions"
    eager
  />
</section>

<section class="gallery-section">
  <div class="how-head">
    <h2>Six core screens, one calm workspace</h2>
    <p>Every security tool lives one tap from Home — from offline TOTP codes to Face ID sign-in approvals and identity verification.</p>
  </div>
  <ul class="gallery">
    {#each AUTHENTIC_SCREENS as screen}
      <li>
        <a href={screen.href} class="shot-card">
          <div class="shot-frame">
            <img src="/authentic/{screen.id}.png" alt={screen.alt} width="1320" height="2868" loading="lazy" decoding="async" />
          </div>
          <h3>{screen.label}</h3>
          <p>{screen.text}</p>
        </a>
      </li>
    {/each}
  </ul>
</section>

<AuthenticFeature
  id="authenticator"
  src="/authentic/02-codes.png"
  alt="AUTHENTIC Authenticator screen listing GitHub, Google Workspace, Slack and Figma TOTP codes"
  kicker="Authenticator"
  title="Two-step codes that never leave your iPhone."
  text="Add accounts by scanning a QR code or entering a Base32 key. Live 6–8 digit codes (SHA1, SHA256, SHA512) stay inside your iOS Keychain on this device only."
  points={['Countdown ring with tap-to-copy', 'Clipboard clears automatically after 60 seconds', 'Locked with Face ID, Touch ID or passcode']}
  href="/authentic/how-it-works#authenticator"
  linkLabel="See how codes work"
/>

<AuthenticFeature
  src="/authentic/03-approve.png"
  alt="AUTHENTIC Security Approval screen showing Diro sign-in attempt, code K7Q-4M2 and Face ID approval"
  kicker="Log in with AUTHENTIC"
  title="Check the code, confirm with Face ID."
  text="Sign in to DIRACO services or approve a payment without typing passwords. Compare the 6-character match code on both screens, verify the device and amount, and sign with your Secure Enclave key."
  points={['QR login on web, one-tap app handoff from Diro', 'Dynamic linking binds amount, currency and recipient', 'New devices wait 24 hours before approving payments']}
  href="/authentic/approvals"
  linkLabel="Explore Login & Approvals"
  reverse
/>

<AuthenticFeature
  src="/authentic/05-devices.png"
  alt="AUTHENTIC Trusted Devices screen showing This iPhone and iPad with Revoke Access button"
  kicker="Trusted Devices"
  title="Every active session under your control."
  text="See every phone or tablet signed in to your account with last activity and IP address, and revoke any device in one tap — cutting off its approval key immediately."
  points={['10-minute ES256 access tokens with rotating refresh tokens', 'Automatic key revocation on logout or token reuse', 'Append-only hash-chained audit log']}
  href="/authentic/security"
  linkLabel="Read the security model"
/>

<AuthenticFeature
  src="/authentic/06-identity.png"
  alt="AUTHENTIC Verify Your Identity screen listing Passport, UAE Emirates ID, European ID card and Residence permit"
  kicker="Identity, EU Wallet & Browser"
  title="Verify your ID, share EU credentials, sign in safely."
  text="Read passport or ID card machine-readable lines on-device, store and share EU Digital Identity documents with selective disclosure, and sign in to government sites inside an isolated browser."
  points={['On-device MRZ parser — raw images never leave the phone', 'OpenID4VCI & OpenID4VP with EU trusted-list checks', 'Government-only Secure Browser with no history or trackers']}
  href="/authentic/identity"
  linkLabel="See Identity & Wallet"
  reverse
/>

<section class="cta">
  <h2>Explore how AUTHENTIC works.</h2>
  <p>Walk through the sign-in flow, approval protocol, EU Wallet and bank-grade controls.</p>
  <div class="actions">
    <a href="/authentic/how-it-works" class="btn btn--big">How it works</a>
    <a href="/authentic/security" class="btn btn--secondary btn--big">Security & Status</a>
  </div>
</section>

<style>
  .split-hero .actions {
    margin-top: 2rem;
  }

  .btn--big {
    min-height: 3.25rem;
    padding: 0.875rem 1.75rem;
    font-size: 1.0625rem;
  }

  .gallery-section {
    border-bottom: 1px dashed var(--ad-line);
  }

  .gallery {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 2rem 1.5rem;
    margin: 0;
    padding: 2.5rem var(--gutter) 3.5rem;
    list-style: none;
  }

  .shot-card {
    display: block;
    color: inherit;
    text-decoration: none;
  }

  .shot-frame {
    height: 24rem;
    padding: 1.25rem 1.25rem 0;
    border-radius: var(--radius-lg);
    background: var(--ad-fill);
    border: 1px solid var(--ad-card-line);
    overflow: hidden;
    transition: border-color 0.2s ease;
  }

  .shot-card:hover .shot-frame {
    border-color: var(--ad-border-strong);
  }

  .shot-frame img {
    display: block;
    width: 100%;
    height: auto;
    border-radius: var(--radius-md) var(--radius-md) 0 0;
    border: 1px solid var(--ad-border);
    border-bottom: 0;
  }

  .shot-card h3 {
    margin: 1rem 0 0.25rem;
    font-size: 1.0625rem;
  }

  .shot-card p {
    margin: 0;
    font-size: 0.9375rem;
    color: var(--ad-muted);
  }

  .cta {
    padding: 4.5rem var(--gutter);
    text-align: center;
  }

  .cta h2 {
    margin: 0;
    font-size: clamp(1.875rem, 3.4vw, 2.5rem);
    letter-spacing: -0.03em;
  }

  .cta p {
    margin: 0.75rem 0 0;
    color: var(--ad-muted);
  }

  .cta .actions {
    justify-content: center;
    margin-top: 2rem;
  }

  @media (max-width: 900px) {
    .gallery {
      grid-template-columns: repeat(2, 1fr);
    }
  }

  @media (max-width: 640px) {
    .gallery {
      display: flex;
      gap: 1rem;
      overflow-x: auto;
      scroll-snap-type: x mandatory;
      scrollbar-width: none;
      padding-bottom: 2.5rem;
    }

    .gallery::-webkit-scrollbar {
      display: none;
    }

    .gallery li {
      flex: 0 0 74%;
      scroll-snap-align: start;
      scroll-margin-left: var(--gutter);
    }

    .shot-frame {
      height: 21rem;
    }
  }
</style>
