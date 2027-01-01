import { resolve } from 'node:path';
import { defineConfig } from 'vite';

/** Bundles build/seed-catalog.mjs for running live Open Icecat imports against local or production EC2 DB. */
export default defineConfig({
  publicDir: false,
  logLevel: 'warn',
  plugins: [
    {
      name: 'sveltekit-env-stub',
      enforce: 'pre',
      resolveId(id) {
        if (id === '$app/environment') return '\0sveltekit-env';
        if (id === '$app/stores') return '\0sveltekit-stores';
        if (id === '$env/dynamic/private') return '\0sveltekit-priv-env';
        if (id === '$env/dynamic/public') return '\0sveltekit-pub-env';
        if (id === 'svelte' || id.startsWith('svelte/')) return '\0svelte-store';
        return null;
      },
      load(id) {
        if (id === '\0sveltekit-env') return 'export const building = false; export const dev = false; export const browser = false; export const version = "cli";';
        if (id === '\0sveltekit-stores') return 'export const page = { subscribe: () => () => {} }; export const navigating = { subscribe: () => () => {} };';
        if (id === '\0sveltekit-priv-env') return 'export const env = process.env;';
        if (id === '\0sveltekit-pub-env') return 'export const env = process.env;';
        if (id === '\0svelte-store') return 'export const writable = (v) => ({ subscribe: (fn) => { fn(v); return () => {}; }, set() {}, update() {} }); export const derived = (s, fn) => ({ subscribe: (cb) => { cb(fn()); return () => {}; } }); export const readable = (v) => ({ subscribe: (fn) => { fn(v); return () => {}; } });';
        return null;
      }
    }
  ],
  resolve: {
    alias: {
      $lib: resolve(__dirname, 'src/lib')
    }
  },
  ssr: {
    external: ['sharp', '@libsql/client']
  },
  build: {
    ssr: 'src/seedCatalog.ts',
    outDir: 'build',
    emptyOutDir: false,
    target: 'node22',
    rollupOptions: {
      external: ['sharp', '@libsql/client'],
      output: { entryFileNames: 'seed-catalog.mjs' }
    }
  }
});
