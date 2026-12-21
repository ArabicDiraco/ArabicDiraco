<script lang="ts">
  import AuthenticShot from '$lib/components/authentic/AuthenticShot.svelte';
  import AuthenticPreview from '$lib/components/authentic/AuthenticPreview.svelte';
</script>

<svelte:head>
  <title>Security & Trusted Devices — AUTHENTIC | Diraco Pay</title>
  <meta name="description" content="AUTHENTIC security architecture: PSD2 SCA, OWASP MASVS v2 controls, rotating refresh tokens, hash-chained audit logs and deployment readiness." />
</svelte:head>

<section class="split-hero">
  <div>
    <p class="kicker">Security & Devices</p>
    <h1>Defence in depth from Secure Enclave to PostgreSQL.</h1>
    <p class="lead">
      Every security decision is enforced both in code and at the database boundary — with device-bound keys, session-checked JWTs, reuse-detected refresh tokens and an append-only audit chain.
    </p>
    <ul class="checks">
      <li>Keychain items stored with <code>ThisDeviceOnly</code> (no iCloud sync)</li>
      <li>Refresh token theft revokes the entire session and its device key</li>
      <li>Append-only SHA-256 hash-chained audit log in PostgreSQL</li>
    </ul>
    <div class="actions">
      <a href="#controls" class="btn btn--big">Security controls</a>
      <a href="#readiness" class="btn btn--secondary btn--big">Launch readiness</a>
    </div>
  </div>
  <AuthenticShot
    src="/authentic/05-devices.png"
    alt="AUTHENTIC Trusted Devices screen showing active iPhone and iPad sessions with Revoke Access"
    label="One-tap session revocation"
    eager
  />
</section>

<AuthenticPreview
  id="devices"
  src="/authentic/preview-security.png"
  alt="Security and settings screens: Trusted Devices, Security Settings, Profile and Verification, Security Log, Add Account"
  kicker="Visibility & control"
  title="Trusted Devices, Security Settings and live Security Log."
  text="Users inspect every active device, configure Face ID auto-lock (Immediately, 1 min or 5 min max), review recent logins and blocked attempts, and revoke access immediately if a device is lost."
  caption="Mockup of Trusted Devices, Security Settings, Profile & Verification, Security Log and Scan QR screens."
/>

<section id="controls" class="section border-b">
  <div class="container">
    <div class="sec-head">
      <p class="kicker">Controls by layer</p>
      <h2>How AUTHENTIC protects accounts</h2>
    </div>
    <div class="cards two-up">
      <div class="card">
        <h3>PSD2 Strong Customer Authentication</h3>
        <p>Combines possession (non-exportable Secure Enclave P-256 key) with inherence (<code>.biometryCurrentSet</code> Face ID / Touch ID), capped at 5 email OTP tries, max 5-minute idle lock and dynamic linking for payments.</p>
      </div>
      <div class="card">
        <h3>OWASP MASVS v2 (L2 + R)</h3>
        <p>No third-party analytics SDKs, 60-second local clipboard expiry, screen-recording protection over codes and approvals, HTTPS-only transport and jailbreak/hooking heuristics blocking payments on modified phones.</p>
      </div>
      <div class="card">
        <h3>Tokens & Replay Protection</h3>
        <p>10-minute ES256 JWTs checked against active sessions on every call. Refresh tokens are 256-bit opaque SHA-256 hashes rotated in a family; any reuse kills the session and device key.</p>
      </div>
      <div class="card">
        <h3>Database-enforced Audit & State</h3>
        <p>PostgreSQL triggers enforce append-only hash-chained rows in <code>audit.audit_events</code> and guard verification status transitions in the same transaction as every change.</p>
      </div>
    </div>
  </div>
</section>

<section id="readiness" class="section">
  <div class="container">
    <div class="sec-head">
      <p class="kicker">Honest engineering status</p>
      <h2>What is built vs. what is needed to go live</h2>
      <p class="sub">Code alone does not make a regulated product. Before opening to production users on <code>authic.org</code>, the following owner and audit items remain:</p>
    </div>
    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>Item</th>
            <th>Status in code</th>
            <th>Required before production</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>Backend API & PostgreSQL</strong></td>
            <td>Built and tested (ASP.NET Core 8 + Postgres 16 integration suite)</td>
            <td>Host <code>api.authic.org</code> with TLS, HSM/KMS signing keys, WAF, SIEM and SMTP</td>
          </tr>
          <tr>
            <td><strong>iOS SwiftUI App</strong></td>
            <td>Swift sources and tests written; design previews verified</td>
            <td>Compile & test on Mac in Xcode 26+, paid Apple Developer team, App Attest & Associated Domains</td>
          </tr>
          <tr>
            <td><strong>Network Pinning</strong></td>
            <td>ATS HTTPS enforced</td>
            <td>Pin production TLS certificate / SPKI hash for <code>api.authic.org</code></td>
          </tr>
          <tr>
            <td><strong>Identity & EU Wallet</strong></td>
            <td>On-device MRZ parser + EUDI Wallet Kit 1.3.2 (test anchors)</td>
            <td>Certified KYC/liveness vendor, production EU LoTE trust anchors and EUDI certification</td>
          </tr>
          <tr>
            <td><strong>Compliance & Audit</strong></td>
            <td>Security controls, SBOM and threat model documented</td>
            <td>Independent penetration test (OWASP MASTG + API), DPIA and DORA ICT risk sign-off</td>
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

  .border-b {
    border-bottom: 1px dashed var(--ad-line);
  }

  .sec-head {
    margin-bottom: 1.75rem;
  }

  .sec-head h2 {
    margin: 0;
    font-size: clamp(1.625rem, 3vw, 2.25rem);
  }

  .sub {
    margin: 0.5rem 0 0;
    max-width: 44rem;
    color: var(--ad-muted);
  }

  .two-up {
    grid-template-columns: repeat(2, 1fr);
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

  @media (max-width: 860px) {
    .two-up {
      grid-template-columns: 1fr;
    }
  }
</style>
