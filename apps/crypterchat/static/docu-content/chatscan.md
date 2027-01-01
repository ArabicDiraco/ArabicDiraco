# ChatScan — On-Chain Message Explorer

> GitHub: [https://github.com/crypterchat/chatscan](https://github.com/crypterchat/chatscan)

**ChatScan** is an open-source block explorer and verification engine for end-to-end encrypted messaging records anchored on-chain.

---

## Key Capabilities

- **Zero-Plaintext Verification**: Inspect transaction references, ciphertext digests, cryptographic protocol metadata, and confirmation status without exposing message content.
- **Append-Only Store**: Guarantees tamper-evident sequencing of encrypted message anchors.
- **REST & SSE Endpoints**: Real-time event streaming and verification endpoints.
- **No External Dependencies**: Pure Node.js 20+ runtime with fast in-memory indexing and disk log persistence.

---

## Quick Start

```bash
# Clone the repository
git clone https://github.com/crypterchat/chatscan.git
cd chatscan

# Run development explorer
npm start # Accessible at http://localhost:3000

# Seed demo traffic (40 encrypted records)
npm run seed

# Run test suite (146 comprehensive tests)
npm test
```

---

## Connecting via SDK

```javascript
import { CdciWallet, ChatSession } from '@crypterchat/chatscan-sdk';

const session = await ChatSession.connect({
  baseUrl: 'https://chatscan.org',
  wallet: new CdciWallet({ 
    network: 'main', 
    user: 'rpcuser', 
    password: process.env.CDCI_RPC_PASSWORD 
  }),
  appVersion: 'crypterchat-1.0',
});

const sent = await session.send('encrypted message payload', { conversation: 'security-channel' });
console.log('Record Reference:', sent.ref);
console.log('Explorer URL:', sent.explorerUrl);
console.log('Anchor TxID:', sent.anchorTxid);
```

---

## Direct Record Submission API

Clients submit **metadata only** to `/api/v1/records`:

```bash
curl -X POST http://localhost:3000/api/v1/records \
  -H 'content-type: application/json' \
  -d '{
        "ciphertextHash": "3f2a...64 hex chars...b1",
        "size": 1024,
        "protocol": "C7",
        "channelHash": "9c81...64 hex chars...0e",
        "nonce": "8f14e45fceea167a5a36dedd4bea2543",
        "anchorTxid": "7b19...64 hex chars...c4",
        "fee": 0.00042,
        "appVersion": "cc-1.0"
      }'
```

*Note: Attempting to submit `content`, `body`, or `plaintext` fields results in an immediate HTTP 400 rejection (`content_rejected`).*
