import type { RequestHandler } from './$types';
import { siteUrl } from '$lib/server/authenticSession';
import { DOC_CATALOG } from '$lib/server/crypterStore';

export const GET: RequestHandler = () => {
  const base = siteUrl();
  const docLines = DOC_CATALOG.map((d) => `- [${d.title}](${base}/docs/cc/${d.id}): ${d.category}`).join('\n');

  const body = `# CrypterChat

> End-to-end encrypted messaging platform, self-hosted private server hub, and zero-plaintext CDCI X11 blockchain explorer (ChatScan).

## Core Pages
- [Home](${base}/): CrypterChat encrypted messaging & self-hosted server overview
- [CDCI X11 Explorer](${base}/explorer): Live SSE explorer for encrypted message commitments and CDCI X11 blocks
- [Zero-Plaintext Privacy Contract](${base}/privacy): Cryptographic specification, CS1 commitment formula, and live plaintext-rejection audit
- [ChatScan Telemetry Lab](${base}/chatscan): Real-time commitment stream and interactive zero-plaintext ingest & anchor simulator
- [Server Hub & API Keys](${base}/api/key): Provision eh_live_public / eh_live_secret API keys, IP allowlists, scopes, and CSV logs
- [Own Server Setup](${base}/server): Configure HTTPS REST, WSS WebSocket, ed25519 identity, and mTLS policies
- [Self-Hosted Server Guide](${base}/docs): Quick start, environment variables, Flutter mainapp bridge, and ChatScan /api/v1 docs
- [Community Discussions](${base}/community): Protocol benchmarks, E2EE reviews, and relay operator discussions
- [Blog & Releases](${base}/blog): Engineering releases, security analyses, and tutorials

## Documentation (Docu)
${docLines}

## ChatScan Public & Ingest API (/api/v1)
- \`GET ${base}/api/v1/status\`: CDCI X11 network status, height, 24h record counts, and rejection counters
- \`GET ${base}/api/v1/chain\`: Active CDCI chain metadata and tip hash
- \`GET ${base}/api/v1/algorithm\`: X11 rounds, CS1 OP_RETURN formula, allowed protocols, and forbidden plaintext fields
- \`GET ${base}/api/v1/records?limit=30&offset=0\`: Paginated zero-plaintext message commitments
- \`POST ${base}/api/v1/records\`: Authenticated zero-plaintext digest ingest (\`Authorization: Bearer <API_KEY>\` or \`X-ChatScan-Key\`). Rejects any plaintext/content field with HTTP 400 \`content_rejected\`.
- \`GET ${base}/api/v1/records/:hash/:id\`: Fetch a specific commitment record
- \`GET ${base}/api/v1/records/:hash/:id/anchor\`: Inspect the 35-byte CS1 OP_RETURN script hex and anchor proof
- \`POST ${base}/api/v1/anchor-payload\`: Compute deterministic \`sha256d("chatscan/1:...")\` commitment and OP_RETURN script
- \`GET ${base}/api/v1/blocks\` & \`GET ${base}/api/v1/blocks/:heightOrHash\`: Inspect CDCI X11 blocks
- \`GET ${base}/api/v1/search?q=\`: Resolve \`{HASH}/{ID}\`, block height, ciphertext hash, or channel hash
- \`GET ${base}/api/v1/stream\`: Live Server-Sent Events (SSE) stream emitting \`status\`, \`record\`, and \`block\` events
- \`GET ${base}/api/protected\`: Verify Bearer API key, IP allowlist, and scopes
`;

  return new Response(body, {
    headers: { 'content-type': 'text/plain; charset=utf-8' }
  });
};
