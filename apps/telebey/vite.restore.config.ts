import { defineConfig } from 'vite';

/** Makes build/restore.mjs, the program that puts a backup back. It comes after the site, because that empties the folder first. */
export default defineConfig({
  publicDir: false,
  logLevel: 'warn',
  build: {
    ssr: 'src/restore.ts',
    outDir: 'build',
    emptyOutDir: false,
    target: 'node22',
    rollupOptions: { output: { entryFileNames: 'restore.mjs' } }
  }
});
