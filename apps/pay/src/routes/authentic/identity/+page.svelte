<script lang="ts">
  import AuthenticShot from '$lib/components/authentic/AuthenticShot.svelte';
  import AuthenticPreview from '$lib/components/authentic/AuthenticPreview.svelte';
</script>

<svelte:head>
  <title>Identity, EU Wallet & Secure Browser — AUTHENTIC | Diraco Pay</title>
  <meta name="description" content="On-device passport and Emirates ID MRZ verification, EU Digital Identity Wallet (OpenID4VCI/OpenID4VP) and government-only Secure Browser." />
</svelte:head>

<section class="split-hero">
  <div>
    <p class="kicker">Identity, Wallet & Browser</p>
    <h1>Verify your ID. Hold EU credentials. Sign in privately.</h1>
    <p class="lead">
      AUTHENTIC combines on-device identity document scanning, an EU Digital Identity Wallet built on EUDI Wallet Kit, and an isolated browser restricted to verified government domains.
    </p>
    <ul class="checks">
      <li>Passport, UAE Emirates ID, European ID and residence permits</li>
      <li>Selective disclosure with Face ID and EU trusted-list checks</li>
      <li>Ephemeral government browser with zero saved history or trackers</li>
    </ul>
    <div class="actions">
      <a href="#identity-flow" class="btn btn--big">Identity flow</a>
      <a href="#eu-wallet" class="btn btn--secondary btn--big">EU Wallet & Browser</a>
    </div>
  </div>
  <AuthenticShot
    src="/authentic/06-identity.png"
    alt="AUTHENTIC Verify Your Identity screen listing Passport, UAE Emirates ID, European ID card and Residence permit"
    label="Read on this device"
    eager
  />
</section>

<AuthenticPreview
  id="identity-flow"
  src="/authentic/preview-identity.png"
  alt="Five-step identity verification flow: Select Document, Scan Passport, Review Capture, Selfie placeholder, Processing Verification"
  kicker="Identity verification"
  title="On-device MRZ reading and server-enforced state machine."
  text="The app parses machine-readable zones (TD1 / TD3 check digits and expiry) on the phone without storing raw camera images. The server tracks verification state (pending → manual_review → verified or rejected) with database triggers."
  caption="Built today: document selection, on-device MRZ parser, review screen and API/DB state machine. Pending vendor integration: live camera capture, NFC passive auth, active liveness and face match."
/>

<AuthenticPreview
  id="eu-wallet"
  src="/authentic/preview-wallet.png"
  alt="EU Digital Identity Wallet screens: Your documents (PID, mDL) and Share data OpenID4VP consent with Face ID"
  kicker="EU Digital Identity Wallet"
  title="Hold a Personal ID or driving licence, share only what is asked."
  text="Built on EUDI Wallet Kit 1.3.2 (Apache-2.0) with Secure Enclave keys and Keychain storage (org.authic.eudi). Supports OpenID4VCI credential offers and OpenID4VP sharing with EU trusted-list enforcement and Face ID consent."
  caption="Test environment configured against EU reference services (issuer.eudiw.dev / wallet-provider.eudiw.dev); test credentials carry a banner and have no legal value."
/>

<AuthenticPreview
  id="secure-browser"
  src="/authentic/preview-browser.png"
  alt="AUTHENTIC Secure Browser home tiles for DigiD, MijnOverheid, Belastingdienst, UWV, DUO, SVB, Rijksoverheid, eHerkenning and EU Login, plus blocked third-party link notice"
  kicker="Secure Browser"
  title="A sandboxed browser for government sign-in only."
  text="Uses a non-persistent WKWebsiteDataStore per session and WebKit content rules that block every non-allowlisted domain, third-party cookie, download, extension and ad tracker — failing closed if rules do not compile."
  caption="Allowlisted domains: digid.nl, overheid.nl, belastingdienst.nl, uwv.nl, duo.nl, svb.nl, rijksoverheid.nl, eherkenning.nl and europa.eu."
/>

<section class="section">
  <div class="container">
    <div class="cards three-up">
      <div class="card">
        <p class="kicker">Privacy</p>
        <h3>Hidden in screenshots</h3>
        <p>Document details in EU Wallet and the Secure Browser are masked while the screen is captured or recorded.</p>
      </div>
      <div class="card">
        <p class="kicker">Trust policy</p>
        <h3>Fail-closed defaults</h3>
        <p>Untrusted issuers and verifiers missing from the EU trusted list are rejected; plain redirect URIs trigger an orange warning.</p>
      </div>
      <div class="card">
        <p class="kicker">Honest status</p>
        <h3>Pre-production scope</h3>
        <p>Certified EUDI wallet attestation (App Attest), production LoTE anchors and a licensed KYC/liveness vendor are required before production launch.</p>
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

  .three-up {
    grid-template-columns: repeat(3, 1fr);
  }

  @media (max-width: 860px) {
    .three-up {
      grid-template-columns: 1fr;
    }
  }
</style>
