<script lang="ts">
  import AuthenticShot from '$lib/components/authentic/AuthenticShot.svelte';
</script>

<svelte:head>
  <title>Login & Payment Approvals — AUTHENTIC | Diraco Pay</title>
  <meta name="description" content="How Log in with AUTHENTIC works for web QR logins, mobile app handoff and PSD2 dynamic-linked payment approvals." />
</svelte:head>

<section class="split-hero">
  <div>
    <p class="kicker">Log in with AUTHENTIC</p>
    <h1>Approve logins and payments with one look.</h1>
    <p class="lead">
      Whether you start on <code>auth.diraco.com</code> with a QR code or tap a button in the Diro mobile app, AUTHENTIC verifies your identity with Face ID and signs the exact request in the Secure Enclave.
    </p>
    <ul class="checks">
      <li>6-character visual match code (<code>K7Q-4M2</code>) prevents phishing relays</li>
      <li>2-minute single-use request with 256-bit scan token</li>
      <li>Dynamic linking binds exact amount, currency and recipient</li>
    </ul>
    <div class="actions">
      <a href="#channels" class="btn btn--big">Web vs App channels</a>
      <a href="#dynamic-linking" class="btn btn--secondary btn--big">Payment rules</a>
    </div>
  </div>
  <AuthenticShot
    src="/authentic/03-approve.png"
    alt="AUTHENTIC Security Approval screen showing Diro sign-in attempt, code K7Q-4M2, device, IP and Face ID approval"
    label="Code K7Q-4M2 · Face ID"
    eager
  />
</section>

<section id="channels" class="section border-b">
  <div class="container">
    <div class="sec-head">
      <p class="kicker">Two entry channels</p>
      <h2>How services start an approval</h2>
      <p class="sub">Services create a request via <code>POST /v1/login-requests</code> and receive both a QR link and a native app deep link.</p>
    </div>

    <div class="cards two-up">
      <article class="card">
        <p class="kicker">Channel: qr (Web)</p>
        <h3>Website QR sign-in</h3>
        <p>Used on desktop and web portals such as <code>auth.diraco.com</code>. The page shows a QR code encoding <code>https://id.authic.org/{'{hash}'}/{'{id}'}/{'{token}'}/{'{code}'}</code> alongside the 6-character code.</p>
        <dl class="details inner-details">
          <div><dt>User action</dt><dd>Scans QR with AUTHENTIC</dd></div>
          <div><dt>Claiming</dt><dd>First scan claims the 256-bit token</dd></div>
          <div><dt>Result channel</dt><dd><code>"qr"</code></dd></div>
        </dl>
      </article>

      <article class="card">
        <p class="kicker">Channel: app (Mobile)</p>
        <h3>Mobile app handoff</h3>
        <p>Used inside mobile apps like Diro via <code>AuthenticLoginButton</code>. Tapping opens <code>authentic://login/{'{hash}'}/{'{id}'}/{'{token}'}/{'{code}'}</code> and returns after Face ID.</p>
        <dl class="details inner-details">
          <div><dt>User action</dt><dd>Taps Log in with AUTHENTIC</dd></div>
          <div><dt>Return URL</dt><dd>Registered callback (e.g. <code>diro://authentic/return</code>)</dd></div>
          <div><dt>Result channel</dt><dd><code>"app"</code></dd></div>
        </dl>
      </article>
    </div>
  </div>
</section>

<section id="dynamic-linking" class="section border-b">
  <div class="container">
    <div class="sec-head">
      <p class="kicker">PSD2 Dynamic Linking</p>
      <h2>Signed approval format & verification</h2>
      <p class="sub">Every approval builds a canonical payload on the server, displays the exact details on the iPhone, and verifies the Secure Enclave ECDSA P-256 DER signature.</p>
    </div>

    <div class="grid-2">
      <div class="card">
        <h3>Canonical signed text</h3>
        <p class="card-p">The iPhone signs this exact UTF-8 payload using its biometric-protected Secure Enclave key after Face ID:</p>
        <pre class="codeblock"><code>AUTHENTIC-APPROVAL-v1
id=&lt;request-uuid&gt;
client=&lt;client-id&gt;
code=&lt;6-char-code&gt;
challenge=&lt;server-challenge&gt;
transaction=125.50 EUR to NL91 …
decision=approve</code></pre>
      </div>

      <div class="card">
        <h3>Server verification checks</h3>
        <ul class="checks compact">
          <li>Request status is <code>approved</code> and matches the server-created ID</li>
          <li><code>signedPayload</code> names your client ID, request ID and <code>decision=approve</code></li>
          <li>For payments, <code>transaction=</code> matches amount (2 decimals), currency and recipient</li>
          <li>ECDSA P-256 / SHA-256 DER signature verifies against <code>devicePublicKey</code></li>
          <li>Request ID is bound server-side to the visitor's HttpOnly session cookie</li>
        </ul>
      </div>
    </div>
  </div>
</section>

<section class="section">
  <div class="container">
    <div class="sec-head">
      <p class="kicker">Account-takeover controls</p>
      <h2>Bank-grade rules enforced by the API</h2>
    </div>
    <div class="cards">
      <div class="card">
        <h3>24-hour new device delay</h3>
        <p>A newly paired iPhone can approve logins right away, but payment approvals are blocked for 24 hours (<code>403 device_too_new</code>).</p>
      </div>
      <div class="card">
        <h3>Same-phone key continuity</h3>
        <p>Re-signing in on the same physical iPhone re-binds its existing Secure Enclave key so the 24-hour trust clock does not reset.</p>
      </div>
      <div class="card">
        <h3>Instant key kill on removal</h3>
        <p>Removing a device in Trusted Devices or detecting refresh-token theft switches off its approval key immediately.</p>
      </div>
      <div class="card">
        <h3>Modified device block</h3>
        <p>On jailbroken or hooked iPhones, AUTHENTIC blocks payment approvals outright and warns on logins.</p>
      </div>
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
    margin-bottom: 2rem;
  }

  .sec-head h2 {
    margin: 0;
    font-size: clamp(1.625rem, 3vw, 2.25rem);
  }

  .sub {
    margin: 0.5rem 0 0;
    max-width: 42rem;
    color: var(--ad-muted);
  }

  .two-up {
    grid-template-columns: repeat(2, 1fr);
  }

  .inner-details {
    margin-top: 1.25rem;
  }

  .grid-2 {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1.25rem;
  }

  .card-p {
    margin-bottom: 1rem !important;
  }

  .codeblock {
    margin: 0;
    padding: 1rem;
    border-radius: var(--radius-md);
    background: var(--ad-fill);
    border: 1px solid var(--ad-border);
    font-size: 0.8125rem;
    line-height: 1.55;
    overflow-x: auto;
    color: var(--ad-ink);
  }

  .codeblock code {
    background: none;
    padding: 0;
  }

  .checks.compact {
    margin-top: 1rem;
    gap: 0.75rem;
  }

  code {
    font-size: 0.875em;
    padding: 0.125rem 0.375rem;
    border-radius: var(--radius-sm);
    background: var(--ad-fill);
    color: var(--ad-ink);
  }

  @media (max-width: 860px) {
    .two-up,
    .grid-2 {
      grid-template-columns: 1fr;
    }
  }
</style>
