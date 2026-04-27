sdk/
├── src/
│ ├── types.ts ← NeuriyUser & NeuriyAuthConfig types
│ ├── client.ts ← Firebase singleton (safe for Next.js SSR)
│ ├── auth.ts ← All auth actions (signIn, signOut, Google, etc.)
│ ├── react.tsx ← NeuriyAuthProvider, useNeuriyAuth, NeuriyAuthGuard
│ └── index.ts ← Public barrel export
├── dist/ ← Built output (CJS + ESM + TypeScript .d.ts)
├── package.json ← npm package config
├── tsconfig.json
└── README.md ← Full usage docs
