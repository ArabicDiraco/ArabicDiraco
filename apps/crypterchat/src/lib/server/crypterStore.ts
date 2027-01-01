import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export interface CrypterGlobals {
  announcementBar: {
    enabled: boolean;
    text: string;
    linkText: string;
    linkUrl: string;
  };
  hero: {
    eyebrow: string;
    title: string;
    description: string;
    appStoreUrl: string;
    googlePlayUrl: string;
  };
  stats: Array<{ number: string; label: string }>;
  cta: {
    title: string;
    body: string;
    primaryBtnText: string;
    primaryBtnUrl: string;
    secondaryBtnText: string;
    secondaryBtnUrl: string;
  };
  githubUrl: string;
  npmUrl: string;
}

export interface CaseStudy {
  id: string;
  name: string;
  title: string;
  body: string;
  isQuote: boolean;
  linkText: string;
  accentColor: string;
  accentBg: string;
  svgCode?: string;
  createdAt: string;
}

export interface BlogPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  bodyMarkdown: string;
  tag: string;
  author: string;
  date: string;
  thumbColor: 'bt-blue' | 'bt-green' | 'bt-amber';
}

export interface CommunityComment {
  id: string;
  authorName: string;
  authorHandle: string;
  date: string;
  body: string;
}

export interface CommunityPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  bodyMarkdown: string;
  authorName: string;
  authorHandle: string;
  date: string;
  views: number;
  likes: number;
  tags: string[];
  pinned?: boolean;
  comments: CommunityComment[];
}

export interface ApiKeyRecord {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  label: string;
  key: string;
  secretKey: string;
  status: 'active' | 'inactive';
  allowedIps: string[];
  accessScopes: string[];
  createdAt: string;
  updatedAt: string;
  lastUsedAt: string | null;
}

export interface ApiLogEntry {
  id: string;
  keyId: string;
  ownerId: string;
  endpoint: string;
  method: string;
  statusCode: number;
  responseTimeMs: number;
  ip: string;
  createdAt: string;
}

export interface ServerConfigRecord {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  name: string;
  restApiUrl: string;
  wsUrl: string;
  identityKey: string;
  requireMtls: boolean;
  ephemeralStorage: boolean;
  status: 'online' | 'offline' | 'unverified';
  lastCheckedAt: string | null;
  updatedAt: string;
}

export interface DocMeta {
  id: string;
  slug: string;
  file: string;
  title: string;
  category: string;
}

interface CrypterStoreData {
  globals: CrypterGlobals;
  caseStudies: CaseStudy[];
  blogPosts: BlogPost[];
  communityPosts: CommunityPost[];
  apiKeys: ApiKeyRecord[];
  apiLogs: ApiLogEntry[];
  serverConfigs: ServerConfigRecord[];
}

export const DOC_CATALOG: DocMeta[] = [
  { id: '1', slug: 'README', file: 'README.md', title: 'CrypterChat Ecosystem Overview', category: 'Overview' },
  { id: '2', slug: 'chatscan', file: 'chatscan.md', title: 'ChatScan Blockchain Explorer', category: 'Protocol' },
  { id: '3', slug: 'webapp', file: 'webapp.md', title: 'WebApp Core & Architecture', category: 'Platform' },
  { id: '4', slug: 'crypterchain', file: 'crypterchain.md', title: 'CrypterChain Smart Contracts', category: 'Protocol' },
  { id: '5', slug: 'ccdatajs', file: 'ccdatajs.md', title: 'CCDATAJS Encryption SDK', category: 'Developers' },
  { id: '6', slug: 'docs', file: 'docs.md', title: 'Self-Hosted Server Guide', category: 'Operations' },
  { id: '7', slug: 'firestore', file: 'firestore.md', title: 'Data & Security Rules', category: 'Security' },
  { id: '8', slug: 'storage', file: 'storage.md', title: 'Encrypted Media Storage', category: 'Security' },
  { id: '9', slug: 'apps', file: 'apps.md', title: 'iOS & Android Mobile Clients', category: 'Clients' }
];

export const COMMUNITY_TAGS = [
  'all',
  'announcements',
  'security',
  'chatscan',
  'contracts',
  'e2ee',
  'protocols',
  'relays'
] as const;

const DATA_DIR = resolve(process.cwd(), '.data');
const DATA_FILE = join(DATA_DIR, 'crypterchat.json');
const DOCS_DIR = resolve(process.cwd(), 'static', 'docu-content');

function seedStore(): CrypterStoreData {
  const now = new Date().toISOString();
  return {
    globals: {
      announcementBar: {
        enabled: true,
        text: 'CrypterChat Protocol v2 · End-to-End Encrypted Messaging & CDCI X11 Explorer',
        linkText: 'Open Explorer',
        linkUrl: '/explorer'
      },
      hero: {
        eyebrow: 'QR-codes & Verified Identity',
        title: 'Own Your\nConversations.\nYour Server.\nYour Rules.',
        description:
          'Connect with people you meet in real life by scanning their CrypterChat QR code or sharing yours. Private, end-to-end encrypted, and running on your own server.',
        appStoreUrl: '/server',
        googlePlayUrl: '/server'
      },
      stats: [
        { number: '100%', label: 'End-to-End Encrypted' },
        { number: '100 MB', label: 'Encrypted File Transfers' },
        { number: 'X11', label: 'CDCI Proof-of-Work Anchors' },
        { number: '0', label: 'Plaintext Stored on Relays' }
      ],
      cta: {
        title: 'Take back control of your messaging.',
        body: 'Deploy your own private CrypterChat server, provision API keys, and inspect live zero-plaintext proofs on ChatScan.',
        primaryBtnText: 'Configure Your Server',
        primaryBtnUrl: '/server',
        secondaryBtnText: 'Read Documentation',
        secondaryBtnUrl: '/docs'
      },
      githubUrl: 'https://github.com/crypterchat/WebApp',
      npmUrl: 'https://www.npmjs.com/package/openpgp'
    },
    caseStudies: [
      {
        id: 'protonmail',
        name: 'Private Teams',
        title: 'End-to-End Encryption for High-Trust Organizations',
        body: '"CrypterChat gives our teams zero-knowledge messaging on infrastructure we fully control. Every payload stays encrypted from device keystore to recipient."',
        isQuote: true,
        linkText: 'Read case study',
        accentColor: '#6d4aff',
        accentBg: '#f3f0ff',
        createdAt: '2026-09-10T10:00:00.000Z'
      },
      {
        id: 'keybase',
        name: 'Verified Identity',
        title: 'Decentralized Identity Verification with WalletConnect & QR',
        body: 'Pair mobile and web clients with signed cryptographic proofs and WalletConnect v2 identity, preventing impersonation across private servers.',
        isQuote: false,
        linkText: 'Read case study',
        accentColor: '#1a73e8',
        accentBg: '#e8f0fe',
        createdAt: '2026-09-12T10:00:00.000Z'
      },
      {
        id: 'mailvelope',
        name: 'ChatScan Audits',
        title: 'Zero-Plaintext On-Chain Anchoring on CDCI X11',
        body: 'Batch message commitments are anchored via OP_RETURN digests on the CDCI X11 chain, giving auditors tamper-evident delivery proofs without exposing plaintext.',
        isQuote: false,
        linkText: 'Read case study',
        accentColor: '#0d9488',
        accentBg: '#f0fdfa',
        createdAt: '2026-09-15T10:00:00.000Z'
      }
    ],
    blogPosts: [
      {
        id: 'crypterchat-v2-streaming-e2ee',
        slug: 'crypterchat-v2-streaming-e2ee',
        title: 'CrypterChat v2.0: Streaming File Encryption & CDCI X11 Anchoring',
        excerpt:
          'Our biggest protocol release introduces 100 MB streaming encrypted file transfers, zero-knowledge relay purging, and live ChatScan explorer verification.',
        bodyMarkdown: `## What's New in CrypterChat v2.0\n\nCrypterChat v2.0 re-architects our transport layer for speed and verifiable privacy.\n\n### Key Highlights\n\n- **100 MB Streaming Attachments:** Large PDFs, archives, and media are chunked and encrypted with AES-256-GCM directly on the sender device before leaving the client.\n- **CDCI X11 Commitments:** Every batched relay envelope produces a compact \`CS1\` OP_RETURN commitment visible in [ChatScan Explorer](/explorer).\n- **Ephemeral Relay Queues:** Once recipient devices acknowledge receipt, encrypted queues are wiped immediately.\n\n### Upgrading Your Private Server\n\nFollow the [Self-Hosted Server Guide](/docs) or configure your endpoints directly in [Own Server Setup](/server).`,
        tag: 'Release',
        author: 'CrypterChat Core Team',
        date: '2026-09-29T00:00:00.000Z',
        thumbColor: 'bt-blue'
      },
      {
        id: 'why-client-side-encryption-matters',
        slug: 'why-client-side-encryption-matters',
        title: 'Why Client-Side Encryption Still Matters for Private Servers',
        excerpt:
          'A deep dive into the CrypterChat threat model: why blind zero-knowledge relays and Curve25519 double ratchets protect you even if a node is compromised.',
        bodyMarkdown: `## Blind Relays by Design\n\nSelf-hosting removes third-party surveillance, but true resilience requires cryptographic guarantees even against infrastructure compromise.\n\n### Double Ratchet Forward Secrecy\n\nEvery conversation negotiates ephemeral Curve25519 keys. Compromise of a single session key never reveals historical transcripts or future messages.\n\n### Metadata Minimization\n\nCrypterChat Explorer indexes only ciphertext hashes, byte sizes, and protocol tags (\`C7\`, \`C7G\`, \`RSE\`). Plaintext content never touches any server disk.`,
        tag: 'Security',
        author: 'Security Engineering',
        date: '2026-09-22T00:00:00.000Z',
        thumbColor: 'bt-green'
      },
      {
        id: 'encrypting-file-uploads-before-relay',
        slug: 'encrypting-file-uploads-before-relay',
        title: 'Encrypting 100 MB File Uploads Before They Hit Your Server',
        excerpt:
          'Step-by-step developer guide using CCDATAJS to encrypt documents in the browser or mobile client before streaming ciphertext to your self-hosted relay.',
        bodyMarkdown: `## Client-Side File Envelope Flow\n\nBefore uploading any document through CrypterChat:\n\n1. Generate a one-time 256-bit content encryption key (CEK).\n2. Encrypt the file stream using AES-256-GCM in 1 MB chunks.\n3. Wrap the CEK with the recipient's public Curve25519 key via CCDATAJS.\n4. Transmit the ciphertext blob and attach the integrity digest.\n\nRead the full SDK reference in [Docu #5 — CCDATAJS](/docs/cc/5).`,
        tag: 'Tutorial',
        author: 'Protocol Docs',
        date: '2026-09-14T00:00:00.000Z',
        thumbColor: 'bt-amber'
      }
    ],
    communityPosts: [
      {
        id: 'ready-for-marketplace-prysel-com-1790671120',
        slug: 'ready-for-marketplace-prysel-com-1790671120',
        title: 'CrypterChat Protocol v2 — Public Readiness & Node Verification',
        excerpt:
          'Benchmark verifying authenticated message anchoring, zero-knowledge relay pipelines, and verified identity authentication for public network rollout.',
        bodyMarkdown: `## Protocol v2 Readiness Overview\n\nThe CrypterChat Protocol v2 deployment candidate has completed end-to-end load testing across global WebSocket relay nodes. All encrypted message payloads are anchored on-chain without exposing plaintext metadata.\n\n## Relay Benchmarks & Latency\n\nUnder simulated traffic of 50,000 concurrent encrypted sessions:\n\n- **Median latency (p50):** < 48ms from device keystore to recipient socket.\n- **Zero-Knowledge Anchor confirmation:** Under 1.8s for validation batches.\n- **Database zeroization:** Ephemeral queues wipe ciphertext within 300ms of delivery confirmation.\n\n## Decentralized Security Verification\n\nIdentity keys are derived strictly using Curve25519 and Ed25519 signatures. Relay servers never have custody of private keys or cryptographic seeds.`,
        authorName: '0x71C8...3A99',
        authorHandle: '@0x71C8...3A99',
        date: 'Sep 29, 2026',
        views: 142,
        likes: 28,
        tags: ['protocols', 'security', 'announcements'],
        pinned: true,
        comments: [
          {
            id: 'c-1',
            authorName: '0x4F2A...8E11',
            authorHandle: '@0x4F2A...8E11',
            date: 'Sep 29, 2026',
            body: 'Confirmed operational across the test cluster. Double ratchet key renewal verified on mobile clients.'
          },
          {
            id: 'c-2',
            authorName: '0x9B1C...55D2',
            authorHandle: '@0x9B1C...55D2',
            date: 'Sep 30, 2026',
            body: 'ChatScan indexing matches the cryptographic root hash for batch #1790671120.'
          }
        ]
      },
      {
        id: 'real-time-e2ee-curve25519-aes-gcm',
        slug: 'real-time-e2ee-curve25519-aes-gcm',
        title: 'Real-Time End-to-End Encryption with Curve25519 & AES-GCM',
        excerpt:
          'Cryptographic Analysis: How CrypterChat implements double ratchet forward secrecy and zero-plaintext storage across decentralized relays.',
        bodyMarkdown: `## Cryptographic Foundation\n\nCrypterChat integrates Curve25519 for ephemeral key exchange and AES-256-GCM for authenticated payload encryption. Each chat session operates a continuous double ratchet algorithm guaranteeing forward secrecy and break-in recovery.\n\n## Zero-Knowledge Relays\n\n1. The client device encrypts the message payload locally using the session ratchet.\n2. The client wraps the ciphertext in an ephemeral transport envelope.\n3. The relay routes the envelope to the recipient's active WebSocket stream.\n4. Once received, the server record is purged immediately.`,
        authorName: '0x4F2A...8E11',
        authorHandle: '@0x4F2A...8E11',
        date: 'Sep 28, 2026',
        views: 285,
        likes: 46,
        tags: ['e2ee', 'security'],
        comments: [
          {
            id: 'c-3',
            authorName: '0x38BD...F825',
            authorHandle: '@0x38BD...F825',
            date: 'Sep 28, 2026',
            body: 'Forward secrecy unit tests pass across all mobile targets (iOS Keystore & Android EncryptedSharedPreferences).'
          }
        ]
      },
      {
        id: 'evaluating-on-chain-anchors-with-chatscan',
        slug: 'evaluating-on-chain-anchors-with-chatscan',
        title: 'Evaluating On-Chain Anchors with ChatScan Explorer',
        excerpt:
          'Benchmarking transaction throughput, hash root generation, and zero-plaintext verification on the ChatScan CDCI X11 block explorer.',
        bodyMarkdown: `## ChatScan Explorer Architecture\n\nChatScan provides an open, auditable explorer for encrypted communication verification. Rather than recording message text, ChatScan captures cryptographic Merkle roots of batched communication proofs.\n\n## Zero-Plaintext Verification\n\nPaste your client-generated transaction reference \`{HASH}/{ID}\` into [Explorer](/explorer) to verify your session anchor without leaking sender or recipient metadata.`,
        authorName: '0x9B1C...55D2',
        authorHandle: '@0x9B1C...55D2',
        date: 'Sep 27, 2026',
        views: 310,
        likes: 54,
        tags: ['chatscan', 'protocols'],
        comments: []
      },
      {
        id: 'welcome-to-crypterchat-community',
        slug: 'welcome-to-crypterchat-community',
        title: 'Welcome to the CrypterChat Developer Community',
        excerpt:
          'Connect with WalletConnect to discuss E2EE protocols, smart contracts, ChatScan telemetry, and self-hosted private relays.',
        bodyMarkdown: `## Why this Community Exists\n\nThe CrypterChat Community brings together cryptographers, app developers, and node operators building private encrypted messaging.\n\n## Participation Guidelines\n\n- **Verified Identity:** Connect your wallet via WalletConnect to create discussions and post replies.\n- **Constructive Reviews:** Share protocol benchmarks, audit notes, and self-hosting tips.\n- **Zero Compromises on Privacy:** Never post private keys, recovery phrases, or secret API tokens.`,
        authorName: 'CrypterChat Core',
        authorHandle: '@crypterchat',
        date: 'Sep 26, 2026',
        views: 520,
        likes: 89,
        tags: ['announcements'],
        comments: []
      },
      {
        id: 'smart-contract-architecture-crypterchain',
        slug: 'smart-contract-architecture-crypterchain',
        title: 'Smart Contract Architecture for CrypterChain BEP-20 / ERC-20',
        excerpt:
          'Audit report, vesting schedules, and decentralized escrow contracts powering relay incentives on the CrypterChat network.',
        bodyMarkdown: `## Contract Architecture\n\nCrypterChain contracts implement multi-signature governance, non-reentrant escrow locks, and gas-optimized batch verification routines on EVM-compatible chains.\n\n## Vesting & Relayer Rewards\n\nDecentralized relays earn staking rewards proportional to verified uptime and message throughput.`,
        authorName: '0x6E4D...11A3',
        authorHandle: '@0x6E4D...11A3',
        date: 'Sep 25, 2026',
        views: 198,
        likes: 37,
        tags: ['contracts', 'security'],
        comments: []
      },
      {
        id: 'ccdatajs-client-signing-multi-device-sync',
        slug: 'ccdatajs-client-signing-multi-device-sync',
        title: 'CCDATAJS: Client-Side Envelope Signing and Multi-Device Sync',
        excerpt:
          'Zero-trust JavaScript/TypeScript protocol library for client signing, device key exchange, and tamper-evident ratchet delivery.',
        bodyMarkdown: `## SDK Overview\n\nCCDATAJS is the foundational TypeScript cryptographic library used by CrypterChat web and mobile clients to establish encrypted messaging sessions.\n\n## Multi-Device Pre-Key Synchronization\n\nWhen linking a desktop client to a mobile device, CCDATAJS performs a QR-authenticated Diffie-Hellman handshake without exposing master keys to any relay.`,
        authorName: '0x38BD...F825',
        authorHandle: '@0x38BD...F825',
        date: 'Sep 24, 2026',
        views: 245,
        likes: 42,
        tags: ['protocols', 'e2ee'],
        comments: []
      }
    ],
    apiKeys: [
      {
        id: 'key-default-node',
        ownerId: 'system-primary',
        ownerName: 'CrypterChat Primary Node',
        ownerEmail: 'ops@arabicdiraco.com',
        label: 'Primary Relay Gateway',
        key: `eh_live_public_${randomBytes(16).toString('hex')}`,
        secretKey: `eh_live_secret_${randomBytes(24).toString('hex')}`,
        status: 'active',
        allowedIps: [],
        accessScopes: ['read_users', 'write_users', 'relay_messages'],
        createdAt: now,
        updatedAt: now,
        lastUsedAt: now
      }
    ],
    apiLogs: [
      {
        id: 'log-seed-1',
        keyId: 'key-default-node',
        ownerId: 'system-primary',
        endpoint: '/api/protected',
        method: 'GET',
        statusCode: 200,
        responseTimeMs: 14,
        ip: '127.0.0.1',
        createdAt: now
      }
    ],
    serverConfigs: [
      {
        id: 'srv-primary-dubai',
        ownerId: 'system-primary',
        ownerName: 'CrypterChat Primary Node',
        ownerEmail: 'ops@arabicdiraco.com',
        name: 'Dubai Relay Primary (DXB-01)',
        restApiUrl: 'https://api.crypterchat.ae',
        wsUrl: 'wss://ws.crypterchat.ae',
        identityKey: 'ed25519:A8B9C7D6E5F4G3H2I1J0K9L8M7N6O5P4Q3R2S1T0U9V',
        requireMtls: true,
        ephemeralStorage: true,
        status: 'online',
        lastCheckedAt: now,
        updatedAt: now
      }
    ]
  };
}

let cache: CrypterStoreData | null = null;

function loadStore(): CrypterStoreData {
  if (cache) return cache;
  mkdirSync(DATA_DIR, { recursive: true });
  if (existsSync(DATA_FILE)) {
    try {
      const parsed = JSON.parse(readFileSync(DATA_FILE, 'utf8')) as Partial<CrypterStoreData>;
      const seeded = seedStore();
      cache = {
        globals: { ...seeded.globals, ...(parsed.globals || {}) },
        caseStudies: Array.isArray(parsed.caseStudies) ? parsed.caseStudies : seeded.caseStudies,
        blogPosts: Array.isArray(parsed.blogPosts) ? parsed.blogPosts : seeded.blogPosts,
        communityPosts: Array.isArray(parsed.communityPosts) ? parsed.communityPosts : seeded.communityPosts,
        apiKeys: Array.isArray(parsed.apiKeys) ? parsed.apiKeys : seeded.apiKeys,
        apiLogs: Array.isArray(parsed.apiLogs) ? parsed.apiLogs : seeded.apiLogs,
        serverConfigs: Array.isArray(parsed.serverConfigs) ? parsed.serverConfigs : seeded.serverConfigs
      };
      return cache;
    } catch {
      // fall through to seed
    }
  }
  cache = seedStore();
  saveStore(cache);
  return cache;
}

function saveStore(data: CrypterStoreData) {
  mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${DATA_FILE}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  renameSync(tmp, DATA_FILE);
  cache = data;
}

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || `item-${Date.now()}`
  );
}

/* ── GLOBALS ── */
export function getGlobals(): CrypterGlobals {
  return structuredClone(loadStore().globals);
}

export function updateGlobals(patch: Partial<CrypterGlobals>): CrypterGlobals {
  const store = loadStore();
  store.globals = {
    ...store.globals,
    ...patch,
    announcementBar: {
      ...store.globals.announcementBar,
      ...(patch.announcementBar || {})
    },
    hero: {
      ...store.globals.hero,
      ...(patch.hero || {})
    },
    cta: {
      ...store.globals.cta,
      ...(patch.cta || {})
    },
    stats: Array.isArray(patch.stats) && patch.stats.length > 0 ? patch.stats : store.globals.stats
  };
  saveStore(store);
  return structuredClone(store.globals);
}

/* ── CASE STUDIES ── */
export function listCaseStudies(): CaseStudy[] {
  return structuredClone(loadStore().caseStudies);
}

export function getCaseStudy(id: string): CaseStudy | null {
  return loadStore().caseStudies.find((c) => c.id.toLowerCase() === id.toLowerCase()) || null;
}

export function upsertCaseStudy(input: Partial<CaseStudy> & { title: string; body: string }): CaseStudy {
  const store = loadStore();
  const id = input.id?.trim() ? slugify(input.id) : slugify(input.name || input.title);
  const existingIdx = store.caseStudies.findIndex((c) => c.id === id);
  const item: CaseStudy = {
    id,
    name: input.name?.trim() || input.title.slice(0, 32),
    title: input.title.trim(),
    body: input.body.trim(),
    isQuote: Boolean(input.isQuote),
    linkText: input.linkText?.trim() || 'Read case study',
    accentColor: input.accentColor?.trim() || '#1a73e8',
    accentBg: input.accentBg?.trim() || '#e8f0fe',
    svgCode: input.svgCode,
    createdAt: existingIdx >= 0 ? store.caseStudies[existingIdx].createdAt : new Date().toISOString()
  };
  if (existingIdx >= 0) store.caseStudies[existingIdx] = item;
  else store.caseStudies.unshift(item);
  saveStore(store);
  return structuredClone(item);
}

export function deleteCaseStudy(id: string): boolean {
  const store = loadStore();
  const before = store.caseStudies.length;
  store.caseStudies = store.caseStudies.filter((c) => c.id !== id);
  if (store.caseStudies.length !== before) {
    saveStore(store);
    return true;
  }
  return false;
}

/* ── BLOG POSTS ── */
export function listBlogPosts(): BlogPost[] {
  return structuredClone(loadStore().blogPosts).sort((a, b) => b.date.localeCompare(a.date));
}

export function getBlogPost(slugOrId: string): BlogPost | null {
  const key = slugOrId.toLowerCase();
  return (
    loadStore().blogPosts.find((p) => p.slug.toLowerCase() === key || p.id.toLowerCase() === key) ||
    null
  );
}

export function upsertBlogPost(
  input: Partial<BlogPost> & { title: string; excerpt: string; bodyMarkdown: string }
): BlogPost {
  const store = loadStore();
  const slug = input.slug?.trim() ? slugify(input.slug) : slugify(input.title);
  const idx = store.blogPosts.findIndex((p) => p.slug === slug || (input.id && p.id === input.id));
  const post: BlogPost = {
    id: idx >= 0 ? store.blogPosts[idx].id : slug,
    slug,
    title: input.title.trim(),
    excerpt: input.excerpt.trim(),
    bodyMarkdown: input.bodyMarkdown,
    tag: input.tag?.trim() || 'Update',
    author: input.author?.trim() || 'CrypterChat Team',
    date: input.date || (idx >= 0 ? store.blogPosts[idx].date : new Date().toISOString()),
    thumbColor:
      input.thumbColor === 'bt-green' || input.thumbColor === 'bt-amber' ? input.thumbColor : 'bt-blue'
  };
  if (idx >= 0) store.blogPosts[idx] = post;
  else store.blogPosts.unshift(post);
  saveStore(store);
  return structuredClone(post);
}

export function deleteBlogPost(slugOrId: string): boolean {
  const store = loadStore();
  const before = store.blogPosts.length;
  store.blogPosts = store.blogPosts.filter((p) => p.slug !== slugOrId && p.id !== slugOrId);
  if (store.blogPosts.length !== before) {
    saveStore(store);
    return true;
  }
  return false;
}

/* ── COMMUNITY ── */
export function listCommunityPosts(opts?: {
  q?: string;
  tag?: string;
  sortBy?: 'latest' | 'popular' | 'comments';
}): CommunityPost[] {
  let list = structuredClone(loadStore().communityPosts);
  const tag = opts?.tag?.trim().toLowerCase();
  const q = opts?.q?.trim().toLowerCase();

  if (tag && tag !== 'all') {
    list = list.filter((p) => p.tags.some((t) => t.toLowerCase() === tag));
  }
  if (q) {
    list = list.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.excerpt.toLowerCase().includes(q) ||
        p.authorName.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
    );
  }

  const sortBy = opts?.sortBy || 'latest';
  if (sortBy === 'popular') {
    list.sort((a, b) => b.views - a.views);
  } else if (sortBy === 'comments') {
    list.sort((a, b) => b.comments.length - a.comments.length);
  }
  return list;
}

export function getCommunityPost(slugOrId: string, incrementViews = false): CommunityPost | null {
  const store = loadStore();
  const key = slugOrId.toLowerCase();
  const post = store.communityPosts.find(
    (p) => p.slug.toLowerCase() === key || p.id.toLowerCase() === key
  );
  if (!post) return null;
  if (incrementViews) {
    post.views += 1;
    saveStore(store);
  }
  return structuredClone(post);
}

export function createCommunityPost(input: {
  title: string;
  bodyMarkdown: string;
  tags: string[];
  authorName: string;
  authorHandle: string;
  pinned?: boolean;
}): CommunityPost {
  const store = loadStore();
  const baseSlug = slugify(input.title);
  const slug = store.communityPosts.some((p) => p.slug === baseSlug)
    ? `${baseSlug}-${Date.now().toString(36)}`
    : baseSlug;
  const plain = input.bodyMarkdown.replace(/[#*_`>\-\n]+/g, ' ').replace(/\s+/g, ' ').trim();
  const post: CommunityPost = {
    id: slug,
    slug,
    title: input.title.trim(),
    excerpt: plain.slice(0, 180) + (plain.length > 180 ? '…' : ''),
    bodyMarkdown: input.bodyMarkdown.trim(),
    authorName: input.authorName.trim(),
    authorHandle: input.authorHandle.trim(),
    date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    views: 1,
    likes: 0,
    tags: input.tags.length > 0 ? input.tags.slice(0, 4) : ['protocols'],
    pinned: Boolean(input.pinned),
    comments: []
  };
  store.communityPosts.unshift(post);
  saveStore(store);
  return structuredClone(post);
}

export function addCommunityComment(
  slugOrId: string,
  input: { authorName: string; authorHandle: string; body: string }
): CommunityComment | null {
  const store = loadStore();
  const post = store.communityPosts.find((p) => p.slug === slugOrId || p.id === slugOrId);
  if (!post) return null;
  const comment: CommunityComment = {
    id: `c-${randomUUID().slice(0, 8)}`,
    authorName: input.authorName.trim(),
    authorHandle: input.authorHandle.trim(),
    date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    body: input.body.trim()
  };
  post.comments.push(comment);
  saveStore(store);
  return structuredClone(comment);
}

export function likeCommunityPost(slugOrId: string): number | null {
  const store = loadStore();
  const post = store.communityPosts.find((p) => p.slug === slugOrId || p.id === slugOrId);
  if (!post) return null;
  post.likes += 1;
  saveStore(store);
  return post.likes;
}

export function deleteCommunityPost(slugOrId: string): boolean {
  const store = loadStore();
  const before = store.communityPosts.length;
  store.communityPosts = store.communityPosts.filter((p) => p.slug !== slugOrId && p.id !== slugOrId);
  if (store.communityPosts.length !== before) {
    saveStore(store);
    return true;
  }
  return false;
}

export function deleteCommunityComment(slugOrId: string, commentId: string): boolean {
  const store = loadStore();
  const post = store.communityPosts.find((p) => p.slug === slugOrId || p.id === slugOrId);
  if (!post) return false;
  const before = post.comments.length;
  post.comments = post.comments.filter((c) => c.id !== commentId);
  if (post.comments.length !== before) {
    saveStore(store);
    return true;
  }
  return false;
}

/* ── API KEYS & LOGS ── */
export function listApiKeys(ownerId?: string): ApiKeyRecord[] {
  const all = structuredClone(loadStore().apiKeys);
  return ownerId ? all.filter((k) => k.ownerId === ownerId) : all;
}

export function getApiKeyByOwner(ownerId: string): ApiKeyRecord | null {
  return loadStore().apiKeys.find((k) => k.ownerId === ownerId) || null;
}

export function generateApiKeyForOwner(input: {
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  label?: string;
}): ApiKeyRecord {
  const store = loadStore();
  const now = new Date().toISOString();
  const existingIdx = store.apiKeys.findIndex((k) => k.ownerId === input.ownerId);
  const record: ApiKeyRecord = {
    id: existingIdx >= 0 ? store.apiKeys[existingIdx].id : `key-${randomUUID().slice(0, 8)}`,
    ownerId: input.ownerId,
    ownerName: input.ownerName,
    ownerEmail: input.ownerEmail,
    label: input.label?.trim() || (existingIdx >= 0 ? store.apiKeys[existingIdx].label : 'Server API Key'),
    key: `eh_live_public_${randomBytes(16).toString('hex')}`,
    secretKey: `eh_live_secret_${randomBytes(24).toString('hex')}`,
    status: 'active',
    allowedIps: existingIdx >= 0 ? store.apiKeys[existingIdx].allowedIps : [],
    accessScopes:
      existingIdx >= 0 ? store.apiKeys[existingIdx].accessScopes : ['read_users', 'relay_messages'],
    createdAt: existingIdx >= 0 ? store.apiKeys[existingIdx].createdAt : now,
    updatedAt: now,
    lastUsedAt: null
  };
  if (existingIdx >= 0) store.apiKeys[existingIdx] = record;
  else store.apiKeys.unshift(record);
  saveStore(store);
  return structuredClone(record);
}

export function createStandaloneApiKey(input: {
  label: string;
  ownerName: string;
  ownerEmail: string;
  accessScopes?: string[];
  allowedIps?: string[];
}): ApiKeyRecord {
  const store = loadStore();
  const now = new Date().toISOString();
  const id = `key-${randomUUID().slice(0, 8)}`;
  const record: ApiKeyRecord = {
    id,
    ownerId: `admin-${id}`,
    ownerName: input.ownerName.trim() || 'Admin Provisioned',
    ownerEmail: input.ownerEmail.trim() || 'ops@arabicdiraco.com',
    label: input.label.trim() || 'CrypterChat Server Key',
    key: `eh_live_public_${randomBytes(16).toString('hex')}`,
    secretKey: `eh_live_secret_${randomBytes(24).toString('hex')}`,
    status: 'active',
    allowedIps: input.allowedIps ?? [],
    accessScopes: input.accessScopes?.length ? input.accessScopes : ['read_users', 'relay_messages'],
    createdAt: now,
    updatedAt: now,
    lastUsedAt: null
  };
  store.apiKeys.unshift(record);
  saveStore(store);
  return structuredClone(record);
}

export function updateApiKey(
  idOrOwner: string,
  patch: Partial<Pick<ApiKeyRecord, 'status' | 'allowedIps' | 'accessScopes' | 'label'>>
): ApiKeyRecord | null {
  const store = loadStore();
  const rec = store.apiKeys.find((k) => k.id === idOrOwner || k.ownerId === idOrOwner);
  if (!rec) return null;
  if (patch.status === 'active' || patch.status === 'inactive') rec.status = patch.status;
  if (Array.isArray(patch.allowedIps)) rec.allowedIps = patch.allowedIps;
  if (Array.isArray(patch.accessScopes)) rec.accessScopes = patch.accessScopes;
  if (typeof patch.label === 'string' && patch.label.trim()) rec.label = patch.label.trim();
  rec.updatedAt = new Date().toISOString();
  saveStore(store);
  return structuredClone(rec);
}

export function revokeApiKey(idOrOwner: string): boolean {
  const store = loadStore();
  const before = store.apiKeys.length;
  store.apiKeys = store.apiKeys.filter((k) => k.id !== idOrOwner && k.ownerId !== idOrOwner);
  if (store.apiKeys.length !== before) {
    saveStore(store);
    return true;
  }
  return false;
}

export function validateBearerApiKey(token: string, ip: string, endpoint: string, method: string): {
  ok: boolean;
  status: number;
  error?: string;
  keyRecord?: ApiKeyRecord;
} {
  const start = Date.now();
  const store = loadStore();
  const rec = store.apiKeys.find((k) => k.key === token || k.secretKey === token);
  const log = (statusCode: number, keyId: string, ownerId: string) => {
    store.apiLogs.unshift({
      id: `log-${randomUUID().slice(0, 8)}`,
      keyId,
      ownerId,
      endpoint,
      method,
      statusCode,
      responseTimeMs: Math.max(2, Date.now() - start),
      ip,
      createdAt: new Date().toISOString()
    });
    if (store.apiLogs.length > 500) store.apiLogs.length = 500;
    saveStore(store);
  };

  if (!rec) {
    log(401, 'invalid', 'anonymous');
    return { ok: false, status: 401, error: 'Unauthorized. Invalid API Key.' };
  }
  if (rec.status !== 'active') {
    log(403, rec.id, rec.ownerId);
    return { ok: false, status: 403, error: 'Forbidden. API Key is inactive.' };
  }
  if (rec.allowedIps.length > 0 && !rec.allowedIps.includes(ip)) {
    log(403, rec.id, rec.ownerId);
    return { ok: false, status: 403, error: `Forbidden. IP ${ip} is not in Allowed IPs.` };
  }
  rec.lastUsedAt = new Date().toISOString();
  log(200, rec.id, rec.ownerId);
  return { ok: true, status: 200, keyRecord: structuredClone(rec) };
}

export function recordApiLog(entry: {
  keyId: string;
  ownerId: string;
  endpoint: string;
  method: string;
  statusCode: number;
  responseTimeMs: number;
  ip: string;
}): void {
  const store = loadStore();
  store.apiLogs.unshift({
    id: `log-${randomUUID().slice(0, 8)}`,
    ...entry,
    createdAt: new Date().toISOString()
  });
  if (store.apiLogs.length > 500) store.apiLogs.length = 500;
  saveStore(store);
}

export function listApiLogs(ownerId?: string, limit = 100): ApiLogEntry[] {
  const all = loadStore().apiLogs;
  const filtered = ownerId ? all.filter((l) => l.ownerId === ownerId) : all;
  return structuredClone(filtered.slice(0, limit));
}

/* ── SELF-HOSTED SERVERS ── */
export function listServerConfigs(ownerId?: string): ServerConfigRecord[] {
  const all = structuredClone(loadStore().serverConfigs);
  return ownerId ? all.filter((s) => s.ownerId === ownerId) : all;
}

export function upsertServerConfig(input: {
  id?: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  name?: string;
  restApiUrl: string;
  wsUrl: string;
  requireMtls: boolean;
  ephemeralStorage: boolean;
  status?: 'online' | 'offline' | 'unverified';
}): ServerConfigRecord {
  const store = loadStore();
  const now = new Date().toISOString();
  const existingIdx = store.serverConfigs.findIndex(
    (s) => (input.id && s.id === input.id) || s.ownerId === input.ownerId
  );
  const existing = existingIdx >= 0 ? store.serverConfigs[existingIdx] : null;
  const record: ServerConfigRecord = {
    id: existing?.id || `srv-${randomUUID().slice(0, 8)}`,
    ownerId: existing?.ownerId || input.ownerId,
    ownerName: existing?.ownerName || input.ownerName,
    ownerEmail: existing?.ownerEmail || input.ownerEmail,
    name: input.name?.trim() || existing?.name || `${input.ownerName}'s Private Server`,
    restApiUrl: input.restApiUrl.trim(),
    wsUrl: input.wsUrl.trim(),
    identityKey:
      existing?.identityKey || `ed25519:${randomBytes(20).toString('hex').toUpperCase()}`,
    requireMtls: Boolean(input.requireMtls),
    ephemeralStorage: Boolean(input.ephemeralStorage),
    status: input.status || existing?.status || 'unverified',
    lastCheckedAt: input.status ? now : existing?.lastCheckedAt || null,
    updatedAt: now
  };
  if (existingIdx >= 0) store.serverConfigs[existingIdx] = record;
  else store.serverConfigs.unshift(record);
  saveStore(store);
  return structuredClone(record);
}

export function deleteServerConfig(id: string): boolean {
  const store = loadStore();
  const before = store.serverConfigs.length;
  store.serverConfigs = store.serverConfigs.filter((s) => s.id !== id);
  if (store.serverConfigs.length !== before) {
    saveStore(store);
    return true;
  }
  return false;
}

/* ── DOCUMENTATION MARKDOWN FILES ── */
export function resolveDocMeta(idOrSlug: string): DocMeta | null {
  const clean = idOrSlug.trim().toLowerCase().replace(/\.md$/, '');
  return (
    DOC_CATALOG.find(
      (d) => d.id === clean || d.slug.toLowerCase() === clean || d.file.toLowerCase() === `${clean}.md`
    ) || null
  );
}

export function readDocMarkdown(idOrSlug: string): { meta: DocMeta; markdown: string } | null {
  const meta = resolveDocMeta(idOrSlug);
  if (!meta) return null;
  const path = join(DOCS_DIR, meta.file);
  if (!existsSync(path)) {
    return { meta, markdown: `# ${meta.title}\n\nDocumentation content coming soon.` };
  }
  return { meta, markdown: readFileSync(path, 'utf8') };
}

export function listAllDocs(): Array<DocMeta & { markdown: string }> {
  return DOC_CATALOG.map((meta) => {
    const loaded = readDocMarkdown(meta.id);
    return { ...meta, markdown: loaded?.markdown || '' };
  });
}

export function writeDocMarkdown(idOrSlug: string, markdown: string): DocMeta | null {
  const meta = resolveDocMeta(idOrSlug);
  if (!meta) return null;
  mkdirSync(DOCS_DIR, { recursive: true });
  writeFileSync(join(DOCS_DIR, meta.file), markdown, 'utf8');
  return meta;
}
