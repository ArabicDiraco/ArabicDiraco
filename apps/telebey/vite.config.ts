import { sveltekit } from '@sveltejs/kit/vite';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [sveltekit()],
  server: {
    port: 3006,
    fs: {
      allow: [resolve(__dirname, '../..')]
    }
  },
  ssr: {
    external: ['sharp']
  },
  build: {
    rollupOptions: {
      external: ['sharp']
    }
  }
});
