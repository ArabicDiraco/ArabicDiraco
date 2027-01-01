# CrypterChat Developer Documentation

> Welcome to the official CrypterChat ecosystem documentation powered by [Docsify](https://github.com/docsifyjs/docsify).

CrypterChat is a private, end-to-end encrypted messaging ecosystem combined with blockchain-backed message anchoring, decentralized identity, and developer APIs.

---

## Ecosystem Overview

The CrypterChat platform consists of several open-source and public repositories:

| Repository | Description | Primary Language / Stack |
| :--- | :--- | :--- |
| **[chatscan](https://github.com/crypterchat/chatscan)** | Block Explorer & On-Chain Message Anchor Verifier | Node.js, Webflow Design System |
| **[WebApp](https://github.com/crypterchat/WebApp)** | Production WebApp with Payload CMS & Web3 Auth | Next.js 16, React 19, TypeScript |
| **[CrypterChain-Token](https://github.com/crypterchat/CrypterChain-Token)** | Smart Contract & Tokenomics for CrypterChain | Solidity / EVM |
| **[CCDATAJS](https://github.com/crypterchat/CCDATAJS)** | JavaScript Client Data Protocol Library | TypeScript, JavaScript |
| **[FirestoreSecurityRules](https://github.com/crypterchat/FirestoreSecurityRules)** | Zero-Trust Backend Security Rules | Firebase Firestore Security Rules |
| **[StorageSecurityRules](https://github.com/crypterchat/StorageSecurityRules)** | Encrypted Media Storage Access Rules | Cloud Storage Security Rules |
| **[mainapp](https://github.com/crypterchat/mainapp)** | Core Messenger Application Backend & Logic | Cross-platform |
| **[new_messenger_crypterchat_preview](https://github.com/crypterchat/new_messenger_crypterchat_preview)** | Messenger Preview & UI Component Library | React / TypeScript |

---

## Core Principles

1. **Zero-Knowledge Architecture**: Plaintext messages never leave user devices.
2. **On-Chain Anchoring**: Cryptographic commitments are verifiable on-chain via [ChatScan](https://github.com/crypterchat/chatscan).
3. **Web3 Native Authentication**: Instant access and API key management using [WalletConnect](https://walletconnect.com).
4. **Decentralized Extensibility**: Open SDKs for building third-party bot integrations and chat plugins.

---

## Quick Navigation

- [Self-Hosted Server Guide (Docs)](docs.md) · [Open Dashboard Docs ↗](http://localhost:3000/docs#)
- [ChatScan Documentation](chatscan.md)
- [WebApp & CMS Documentation](webapp.md)
- [CrypterChain Token](crypterchain.md)
- [CCDATAJS SDK](ccdatajs.md)
- [Security Rules](firestore.md)
- [Messenger Apps](apps.md)
