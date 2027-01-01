# Self-Hosted Server Guide

> Take full control of your private communication. Deploy your own zero-knowledge, end-to-end encrypted backend for CrypterChat.
> 
> 🔗 **Interactive Dashboard**: View the full interactive guide with tabs and diagrams at [Docs](http://localhost:3000/docs#).

---

## How CrypterChat Works

CrypterChat is designed with a decoupled architecture. The iOS and Android mobile apps act strictly as clients. They handle the UI, push notifications, and local keystore management, but they **rely on your private server** to route encrypted messages.

- **End-to-End Encryption**: All messages are encrypted on the device using AES-256-GCM and Curve25519. Your server only ever sees ciphertext. It cannot read any message contents.
- **Zero-Knowledge Storage**: The server acts as a relay. It queues encrypted payloads in PostgreSQL just long enough for the recipient device to pull them, after which they are instantly wiped.

---

## Prerequisites

Before starting, ensure your system has the following software installed:

1. **Node.js (v18 or higher)**: Required to run the WebSocket and Express server runtime.
2. **PostgreSQL (v14 or higher)**: For storing user credentials, public keys, and encrypted message queues.
3. **Redis (Optional but Recommended)**: Required for horizontal scaling of WebSocket connections across multiple instances.

---

## Quick Start

### 1. Clone the Server Repository

```bash
git clone https://github.com/crypterchat/server.git
cd server
npm install
```

### 2. Configure Environment

Copy the example environment file and fill in your database credentials:

```bash
cp .env.example .env
nano .env
```

### 3. Run Database Migrations

Initialize database tables and indexes:

```bash
npm run db:migrate
```

### 4. Start the Server

```bash
# Development mode with hot-reloading
npm run dev

# Production daemon
npm run build && npm start
```

---

## Configuration & Environment Variables

| Variable | Description | Default / Example |
| :--- | :--- | :--- |
| `PORT` | HTTP & WebSocket port | `4000` |
| `DATABASE_URL` | PostgreSQL connection URI | `postgresql://user:pass@localhost:5432/crypterchat` |
| `JWT_SECRET` | Secret for short-lived session tokens | `your-secure-random-secret` |
| `REDIS_URL` | Redis instance for pub/sub | `redis://localhost:6379` |
| `ALLOW_REGISTRATION` | Allow new user signups | `true` |

---

## Connect the Mobile App

1. Open the CrypterChat app on iOS or Android.
2. Go to **Settings > Server Configuration**.
3. Select **Custom Server** and enter your server's endpoint:
   ```
   wss://your-domain.com/ws
   ```
4. Tap **Verify & Connect**. The indicator turns green once verified.

---

## Jump To

- [Interactive Dashboard Guide](http://localhost:3000/docs#)
- [chatscan Block Explorer](chatscan.md)
- [WebApp Technical Specs](webapp.md)
- [Back to Ecosystem Overview](README.md)
