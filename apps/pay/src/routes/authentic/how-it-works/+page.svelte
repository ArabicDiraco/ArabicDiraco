<script lang="ts">
  import AuthenticShot from '$lib/components/authentic/AuthenticShot.svelte';
  import AuthenticPreview from '$lib/components/authentic/AuthenticPreview.svelte';
</script>

<svelte:head>
  <title>How AUTHENTIC works — AUTHENTIC | Diraco Pay</title>
  <meta name="description" content="Step-by-step guide to how AUTHENTIC works: passwordless email + passkey sign-in, offline TOTP codes, QR login approvals and backend architecture." />
</svelte:head>

<section class="split-hero">
  <div>
    <p class="kicker">How AUTHENTIC works</p>
    <h1>Zero passwords. Keys stay on your iPhone.</h1>
    <p class="lead">
      AUTHENTIC splits what stays on your phone from what lives on the server: two-step secrets and Secure Enclave keys never leave your device, while sessions and approvals are verified server-side.
    </p>
    <ul class="checks">
      <li>Email code + Passkey for account sign-in</li>
      <li>RFC 6238 TOTP codes stored in device-only Keychain</li>
      <li>One QR scanner for setup, login approvals and EU Wallet</li>
    </ul>
    <div class="actions">
      <a href="#flows" class="btn btn--big">See the 3 core flows</a>
      <a href="/authentic/approvals" class="btn btn--secondary btn--big">Approval protocol</a>
    </div>
  </div>
  <AuthenticShot
    src="/authentic/04-scan.png"
    alt="AUTHENTIC Scan QR Code screen for setup codes and login approvals"
    label="One scanner for setup and login"
    eager
  />
</section>

<section id="flows" class="how-section">
  <div class="how-head">
    <h2>Three flows in everyday use</h2>
    <p>From your first sign-in to approving a DIRACO payment, every step is designed so a stolen email inbox or screenshot cannot authorise access.</p>
  </div>
  <div class="how">
    <div class="how-col">
      <span class="how-num">1</span>
      <h3>Sign in with email + passkey</h3>
      <p>Enter your email and the 6-digit code sent to it. On your first sign-in, AUTHENTIC registers a Face ID passkey for <code>authic.org</code>. Every later sign-in requires both the email code and your passkey.</p>
      <div class="how-demo">
        <ul class="flow-list">
          <li><span>Step 1</span><b>Email + 6-digit OTP (max 5 tries)</b></li>
          <li><span>Step 2</span><b>Passkey challenge (Face ID)</b></li>
          <li><span>Step 3</span><b>10m ES256 JWT + 30d refresh</b></li>
        </ul>
      </div>
    </div>
    <div class="how-col" id="authenticator">
      <span class="how-num">2</span>
      <h3>Generate 2FA codes offline</h3>
      <p>Scan an <code>otpauth://totp/…</code> QR code or enter a Base32 key by hand. Secrets stay in the iOS Keychain (<code>ThisDeviceOnly</code>, never synced). Tap a code to copy; it clears after 60 seconds.</p>
      <div class="how-demo">
        <ul class="flow-list">
          <li><span>Algorithms</span><b>SHA1, SHA256, SHA512</b></li>
          <li><span>Digits</span><b>6 or 8 digits + countdown ring</b></li>
          <li><span>Server</span><b>Knows nothing about your TOTP accounts</b></li>
        </ul>
      </div>
    </div>
    <div class="how-col">
      <span class="how-num">3</span>
      <h3>Approve logins & payments</h3>
      <p>Scan a DIRACO website QR code or tap <strong>Log in with AUTHENTIC</strong> in Diro. Check the 6-character match code (e.g. <code>K7Q-4M2</code>), device, IP and amount, then sign with Face ID.</p>
      <div class="how-demo">
        <ul class="flow-list">
          <li><span>Lifetime</span><b>2 minutes, single-use token</b></li>
          <li><span>Signature</span><b>ECDSA P-256 in Secure Enclave</b></li>
          <li><span>Payments</span><b>Amount & recipient locked in payload</b></li>
        </ul>
      </div>
    </div>
  </div>
</section>

<AuthenticPreview
  src="/authentic/preview-app.png"
  alt="Four AUTHENTIC app screens: Home, Authenticator, Security Approval and Security Verification lock"
  kicker="App overview"
  title="Home, Authenticator, Approvals and App Lock."
  text="The three-tab interface keeps your security score, TOTP codes and device settings separated, while incoming approvals and the Face ID lock screen cover sensitive screens immediately."
  caption="Mockup built from the AUTHENTIC design tokens and SwiftUI layouts (Home, Authenticator, Security Approval, App Lock)."
/>

<AuthenticPreview
  src="/authentic/preview-signin.png"
  alt="Five-step sign-in flow: Welcome, Email, Email code, Create passkey, Confirm with passkey"
  kicker="Passwordless onboarding"
  title="Email verification paired with a device passkey."
  text="First sign-in creates a WebAuthn passkey bound to authic.org. On every future login, verifying the email code returns a passkey challenge ticket instead of a session until Face ID confirms."
  caption="Onboarding flow: Welcome → Email → 6-digit Email Code → Create Passkey → Confirm with Passkey."
/>

<section class="section">
  <div class="container">
    <div class="spec-head">
      <p class="kicker">Architecture & components</p>
      <h2>How the pieces fit together</h2>
    </div>
    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>Component</th>
            <th>Role</th>
            <th>Where data lives</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>iOS App</strong> (<code>nl.verificatie.authenticatie</code>)</td>
            <td>SwiftUI app (iOS 17+) for TOTP, approvals, passkeys, EU Wallet, MRZ scan and Secure Browser</td>
            <td>iOS Keychain (<code>ThisDeviceOnly</code>) and Secure Enclave</td>
          </tr>
          <tr>
            <td><strong>API</strong> (<code>api.authic.org</code>)</td>
            <td>ASP.NET Core 8 minimal API for email OTP, ES256 sessions, login approvals, devices and verification cases</td>
            <td>PostgreSQL 16 (<code>auth.*</code>, <code>identity.*</code>, <code>audit.*</code>)</td>
          </tr>
          <tr>
            <td><strong>Service SDKs</strong> (<code>sdk/node</code>, <code>sdk/web</code>, <code>sdk/swift</code>)</td>
            <td>Lets auth.diraco.com and Diro create login/payment requests, show QR/match code and verify signatures</td>
            <td>Server verifies ECDSA DER signature with <code>devicePublicKey</code></td>
          </tr>
          <tr>
            <td><strong>Fallback Page</strong> (<code>id.authic.org</code>)</td>
            <td>Handles normal camera-app QR scans with SHA-256 hash check and universal links into AUTHENTIC</td>
            <td>Stateless integrity check on link parameters</td>
          </tr>
        </tbody>
      </table>
    </div>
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

  .how-section {
    border-bottom: 1px dashed var(--ad-line);
  }

  .how-demo {
    height: auto;
    padding-bottom: 2rem;
  }

  .flow-list {
    margin: 0;
    padding: 0;
    list-style: none;
    border: 1px solid var(--ad-card-line);
    border-radius: var(--radius-md);
    background: var(--ad-fill);
  }

  .flow-list li {
    display: flex;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.625rem 0.875rem;
    font-size: 0.8125rem;
    border-bottom: 1px dashed var(--ad-line);
  }

  .flow-list li:last-child {
    border-bottom: 0;
  }

  .flow-list span {
    color: var(--ad-muted);
    white-space: nowrap;
  }

  .flow-list b {
    text-align: right;
    color: var(--ad-ink);
    font-weight: 600;
  }

  .spec-head {
    margin-bottom: 1.5rem;
  }

  .spec-head h2 {
    margin: 0;
    font-size: clamp(1.5rem, 2.8vw, 2rem);
  }

  .table-wrap {
    overflow-x: auto;
  }

  code {
    font-size: 0.875em;
    padding: 0.125rem 0.375rem;
    border-radius: var(--radius-sm);
    background: var(--ad-fill);
    color: var(--ad-ink);
  }
</style>
