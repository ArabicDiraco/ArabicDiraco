import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig, type Plugin } from 'vitest/config';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

/*
 * Browser shims for the self-custodial wallet (src/lib/wallet-core). The WDK packages run inside
 * a dedicated Web Worker in the browser. Mirrors wdk-wallet-web's apps/svelte/vite.config.ts (MIT),
 * adapted to this Vite version:
 *  - sodium-universal -> a shim over the pure-JS sodium-javascript (real memzero, nothing faked)
 *  - buffer -> the npm Buffer polyfill; the worker installs it as a global before WDK loads
 *    (src/lib/wallet-core/src/wdk/worker-globals.ts). It is not injected into files, because adding
 *    an import to a CommonJS dependency makes the bundler stop converting its require() calls.
 *  - events -> the npm EventEmitter polyfill (TronWeb and the Solana client use it)
 *  - ws, ledger-bitcoin and other Node built-ins -> an empty module (dead/optional paths in the browser)
 * The shims apply to browser code only (client and worker); server code keeps real Node modules.
 */
const require = createRequire(import.meta.url);
const local = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const EMPTY = local('./src/lib/wallet/empty.ts');
const SODIUM = local('./src/lib/wallet/sodium-shim.ts');
const BUFFER = require.resolve('buffer/');
const EVENTS = require.resolve('events/');
const NODE_BUILTINS = new Set(['crypto', 'stream', 'http', 'https', 'os', 'zlib', 'net', 'tls', 'fs']);

function browserShims(): Plugin {
  return {
    name: 'diraco-wallet-browser-shims',
    enforce: 'pre',
    resolveId(source, _importer, options) {
      if (options?.ssr) return null;
      if (source === 'sodium-universal') return SODIUM;
      if (source === 'buffer') return BUFFER;
      if (source === 'events' || source === 'node:events') return EVENTS;
      if (source === 'ws' || source === 'ledger-bitcoin') return EMPTY;
      const bare = source.startsWith('node:') ? source.slice(5) : source;
      if (NODE_BUILTINS.has(bare)) return EMPTY;
      return null;
    }
  };
}

/** The same shims for Vite's dev-time dependency pre-bundling (esbuild), which skips Vite plugins. */
const esbuildShims = {
  name: 'diraco-wallet-esbuild-shims',
  setup(build: { onResolve(o: { filter: RegExp }, cb: (a: { path: string }) => { path: string } | undefined): void }) {
    build.onResolve({ filter: /^(node:)?(sodium-universal|buffer|events|ws|ledger-bitcoin|crypto|stream|http|https|os|zlib|net|tls|fs)$/ }, (a) => {
      const bare = a.path.replace(/^node:/, '');
      if (bare === 'sodium-universal') return { path: SODIUM };
      if (bare === 'buffer') return { path: BUFFER };
      if (bare === 'events') return { path: EVENTS };
      return { path: EMPTY };
    });
  }
};

export default defineConfig(({ mode }) => ({
  plugins: [...(mode === 'test' ? [] : [browserShims()]), sveltekit()],
  server: { port: 3003 },
  define: mode === 'test' ? {} : { global: 'globalThis' },
  optimizeDeps: { include: ['buffer', 'events', 'sodium-javascript'], esbuildOptions: { plugins: [esbuildShims], define: { global: 'globalThis' } } },
  worker: { format: 'es' as const, plugins: () => [browserShims()] },
  build: { chunkSizeWarningLimit: 4000 },
  test: { include: ['src/**/*.test.ts'] }
}));
