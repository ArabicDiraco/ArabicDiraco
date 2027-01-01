# `@telebey/cloud-sdk`

Zero-dependency TypeScript SDK for **Telebey Cloud** — resumable chunked uploads for 5G/Wi-Fi, Wireless QR phone drops, file versioning, Dropbox-style file requests, and live SSE sync.

## Quick Start

```ts
import { TelebeyCloudClient, uploadWirelessFile } from '@telebey/cloud-sdk';

const cloud = new TelebeyCloudClient({
  baseUrl: 'https://telebey.com',
  apiKey: process.env.TELEBEY_CLOUD_KEY
});

// Resumable chunked upload with automatic retry + progress
const result = await cloud.uploadResumable(file, {
  folderHash: '0',
  chunkSize: 1024 * 1024, // 1 MB chunks
  onProgress: ({ percent, bytesPerSecond }) => {
    console.log(`${percent}% (${Math.round(bytesPerSecond / 1024)} KB/s)`);
  }
});

// Start a Wireless QR phone-to-cloud drop session
const { dropUrl, qrSvg, session } = await cloud.createWirelessSession({
  folderHash: '0',
  expiresMinutes: 30
});

// Upload wirelessly from any mobile device using the token
await uploadWirelessFile('https://telebey.com', session.token, photoBlob, {
  fileName: 'IMG_4021.jpg'
});
```
