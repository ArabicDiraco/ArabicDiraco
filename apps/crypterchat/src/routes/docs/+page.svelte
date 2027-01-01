<script lang="ts">
  function downloadConfig() {
    const cfg = {
      name: 'CrypterChat Private Server',
      restApiUrl: 'https://api.yourdomain.com',
      wsUrl: 'wss://ws.yourdomain.com',
      e2ee: { cipher: 'AES-256-GCM', keyExchange: 'Curve25519' },
      explorerUrl: '/explorer',
      generatedAt: new Date().toISOString()
    };
    const blob = new Blob([JSON.stringify(cfg, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'crypterchat-client-config.json';
    a.click();
    URL.revokeObjectURL(url);
  }
</script>

<svelte:head>
  <title>Self-Hosted Server Guide | CrypterChat</title>
  <meta name="description" content="Deploy your own zero-knowledge, end-to-end encrypted backend for the CrypterChat app." />
</svelte:head>

<div class="dash-page-root">
  <div
    class="dash-banner"
    style="min-height: 260px; background: linear-gradient(135deg, rgba(11,18,32,0.88), rgba(26,115,232,0.82)), url('/docs-hero-bg.png') center / cover no-repeat;"
  >
    <div class="dash-banner-inner" style="display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; flex-wrap: wrap;">
      <div>
        <div class="dash-banner-lbl">CrypterChat Operations</div>
        <h1>Self-Hosted Server Guide</h1>
        <p>
          Take full control of your private communication. Deploy your own zero-knowledge,
          end-to-end encrypted backend for the CrypterChat app.
        </p>
      </div>
      <a href="#quick-start" class="btn btn-white">Get Started →</a>
    </div>
  </div>

  <div class="dash-subnav">
    <div class="dash-subnav-inner">
      <a href="#how-it-works" class="dash-tab active">How It Works</a>
      <a href="#prerequisites" class="dash-tab">Prerequisites</a>
      <a href="#quick-start" class="dash-tab">Quick Start</a>
      <a href="#configuration" class="dash-tab">Environment Vars</a>
      <a href="#connect-app" class="dash-tab">Connect App</a>
      <a href="#chatscan-api" class="dash-tab">ChatScan v1 API</a>
      <a href="/docs/cc/1" class="dash-tab" style="background: rgba(26,115,232,0.12); color: #1a73e8;">
        Docu (Ecosystem &amp; Repos) →
      </a>
    </div>
  </div>

  <div class="dash-content cc-prose" style="max-width: 960px;">
    <section id="how-it-works" style="margin-top: 8px;">
      <h2>How CrypterChat Works</h2>
      <p>
        CrypterChat is designed with a decoupled architecture. The iOS and Android mobile apps
        handle UI, push notifications, and local keystore management, while relying on
        <strong>your private server</strong> to route encrypted messages.
      </p>
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; margin-top: 16px;">
        <div class="dash-panel" style="margin: 0;">
          <h3 style="margin-top: 0;">End-to-End Encryption</h3>
          <p style="margin: 0; font-size: 14px;">
            All messages are encrypted on-device using AES-256-GCM and Curve25519. Your server
            only ever handles ciphertext and cannot decrypt message payloads.
          </p>
        </div>
        <div class="dash-panel" style="margin: 0;">
          <h3 style="margin-top: 0;">Zero-Knowledge Storage</h3>
          <p style="margin: 0; font-size: 14px;">
            The relay queues encrypted payloads only until the recipient device confirms receipt,
            then immediately wipes ephemeral records.
          </p>
        </div>
      </div>
    </section>

    <section id="prerequisites">
      <h2>Prerequisites</h2>
      <ul>
        <li><strong>Node.js (v18+):</strong> Required to run the WebSocket and REST relay server runtime.</li>
        <li><strong>PostgreSQL (v14+):</strong> Stores user public keys, node metadata, and ephemeral encrypted queues.</li>
        <li><strong>Redis (Optional):</strong> Enables horizontal WebSocket pub/sub across clustered relays.</li>
      </ul>
    </section>

    <section id="quick-start">
      <h2>Quick Start Guide</h2>
      <p>Deploy your private CrypterChat backend in five commands:</p>
      <pre class="md-pre"><code>git clone https://github.com/crypterchat/WebApp.git
cd crypterchat-server
npm install
cp .env.example .env
npm run db:migrate &amp;&amp; npm run start</code></pre>
    </section>

    <section id="configuration">
      <h2>Environment Variables</h2>
      <div class="md-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Variable</th>
              <th>Description</th>
              <th>Required</th>
            </tr>
          </thead>
          <tbody>
            <tr><td><code>PORT</code></td><td>HTTP/WebSocket listening port (default: 3000)</td><td>No</td></tr>
            <tr><td><code>DATABASE_URL</code></td><td>PostgreSQL connection string</td><td><strong>Yes</strong></td></tr>
            <tr><td><code>JWT_SECRET</code></td><td>Signing key for client session tokens</td><td><strong>Yes</strong></td></tr>
            <tr><td><code>REDIS_URL</code></td><td>Redis URL for horizontal WebSocket pub/sub</td><td>No</td></tr>
          </tbody>
        </table>
      </div>
    </section>

    <section id="connect-app">
      <h2>Connecting the Mobile App (Flutter <code>mainapp</code>)</h2>
      <div class="dash-panel" style="display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap;">
        <div style="max-width: 560px;">
          <p style="margin: 0;">
            Open CrypterChat on iOS or Android, go to <strong>Settings → Advanced → Custom Server</strong>,
            and point it to your HTTPS endpoint or configure it in <a href="/server">Own Server Setup</a>.
          </p>
        </div>
        <button type="button" class="btn btn-primary" on:click={downloadConfig}>
          Download Client Config (.json)
        </button>
      </div>
      <p style="margin-top: 14px;">
        To anchor encrypted <code>mainapp</code> messages on the CDCI X11 Explorer right after X25519 + AES encryption,
        submit only the SHA-256 digest and byte size using your <a href="/api/key">Server Hub API Key</a>:
      </p>
      <pre class="md-pre"><code>class ChatScanIngestService &#123;
  final String baseUrl;
  final String apiKey;
  ChatScanIngestService(this.baseUrl, this.apiKey);

  Future&lt;void&gt; recordCiphertextDigest(&#123;
    required List&lt;int&gt; encryptedBytes,
    required String chatRoomId,
    required bool isGroup,
  &#125;) async &#123;
    final ciphertextHash = sha256.convert(encryptedBytes).toString();
    final channelHash = sha256.convert(utf8.encode(chatRoomId)).toString();
    await http.post(
      Uri.parse('$baseUrl/api/v1/records'),
      headers: &#123;
        'Authorization': 'Bearer $apiKey',
        'Content-Type': 'application/json',
      &#125;,
      body: jsonEncode(&#123;
        'ciphertextHash': ciphertextHash,
        'size': encryptedBytes.length,
        'protocol': isGroup ? 'C7G' : 'C7',
        'channelHash': channelHash,
        'appVersion': '2.0.14',
      &#125;),
    );
  &#125;
&#125;</code></pre>
    </section>

    <section id="chatscan-api">
      <h2>ChatScan <code>/api/v1</code> Protocol Reference</h2>
      <p>
        Every endpoint strictly enforces CrypterChat's <a href="/privacy">Zero-Plaintext Contract</a>. Any request
        containing <code>content</code>, <code>body</code>, <code>text</code>, <code>message</code>, <code>plaintext</code>,
        <code>payload</code>, <code>data</code>, or <code>ciphertext</code> is rejected with <code>HTTP 400 content_rejected</code>.
      </p>
      <div class="md-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Endpoint</th>
              <th>Auth</th>
              <th>Description</th>
            </tr>
          </thead>
          <tbody>
            <tr><td><code>GET /api/v1/status</code></td><td>Public</td><td>Live CDCI X11 chain status, 24h record counts, and rejection telemetry</td></tr>
            <tr><td><code>GET /api/v1/records</code></td><td>Public</td><td>Paginated list of indexed zero-plaintext message commitments</td></tr>
            <tr><td><code>POST /api/v1/records</code></td><td><code>Bearer</code> / <code>X-ChatScan-Key</code></td><td>Ingest metadata-only digest, anchor commitment, and broadcast via SSE</td></tr>
            <tr><td><code>POST /api/v1/anchor-payload</code></td><td>Public</td><td>Compute deterministic 35-byte <code>CS1</code> <code>OP_RETURN</code> script hex</td></tr>
            <tr><td><code>GET /api/v1/blocks</code> &amp; <code>/blocks/:id</code></td><td>Public</td><td>Inspect CDCI X11 blocks and their included commitments</td></tr>
            <tr><td><code>GET /api/v1/search?q=</code></td><td>Public</td><td>Resolve <code>&#123;HASH&#125;/&#123;ID&#125;</code>, ciphertext hash, block height, or channel hash</td></tr>
            <tr><td><code>GET /api/v1/stream</code></td><td>Public (SSE)</td><td>Real-time Server-Sent Events stream (<code>status</code>, <code>record</code>, <code>block</code>)</td></tr>
          </tbody>
        </table>
      </div>
    </section>

    <section id="docu">
      <h2>Docu: Ecosystem &amp; Technical Specifications</h2>
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; margin-top: 12px;">
        <a href="/docs/cc/2" class="community-card" style="text-decoration: none;">
          <strong>ChatScan Explorer</strong>
          <div class="cc-muted" style="font-size: 13px; margin-top: 4px;">Zero-plaintext message indexer &amp; CDCI X11 verifier.</div>
        </a>
        <a href="/docs/cc/3" class="community-card" style="text-decoration: none;">
          <strong>WebApp Core</strong>
          <div class="cc-muted" style="font-size: 13px; margin-top: 4px;">Frontend architecture, CMS, and identity flows.</div>
        </a>
        <a href="/docs/cc/4" class="community-card" style="text-decoration: none;">
          <strong>CrypterChain Contracts</strong>
          <div class="cc-muted" style="font-size: 13px; margin-top: 4px;">Tokenomics, vesting, and relay staking rules.</div>
        </a>
        <a href="/docs/cc/5" class="community-card" style="text-decoration: none;">
          <strong>CCDATAJS SDK</strong>
          <div class="cc-muted" style="font-size: 13px; margin-top: 4px;">Client-side signing and double-ratchet envelopes.</div>
        </a>
      </div>
    </section>
  </div>
</div>
