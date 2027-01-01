# CrypterChat WebApp

> GitHub: [https://github.com/crypterchat/WebApp](https://github.com/crypterchat/WebApp)

The **CrypterChat WebApp** is the central developer platform, marketing frontend, and CMS-driven community portal.

---

## Architecture Highlights

- **Next.js 16 + React 19**: App Router, Turbopack, Server Components, and Server Actions.
- **Payload CMS 3**: Embedded headless CMS running over Neon PostgreSQL (`@payloadcms/db-postgres`) for managing blogs, navigation, and landing sections.
- **Web3 Authentication**: Native [WalletConnect](https://walletconnect.com) v2 modal integration with QR-code scanning and address resolution.
- **Developer Hub**:
  - `/api/key`: API key management for SDK developers.
  - `/server`: Real-time backend status and ping latency monitoring.
  - `/community`: Web3-authenticated discussions and feedback forum.
  - `/chatscan`: Embedded on-chain explorer interface.

---

## Local Development

```bash
# Clone the repository
git clone https://github.com/crypterchat/WebApp.git
cd WebApp

# Install dependencies (respecting legacy peer deps)
npm install

# Start development server
npm run dev # http://localhost:3000
```
