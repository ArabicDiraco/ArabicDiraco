import node from '@sveltejs/adapter-node';
import netlify from '@sveltejs/adapter-netlify';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
  preprocess: vitePreprocess(),
  kit: {
    // Netlify sets NETLIFY while it builds, its command line tool NETLIFY_LOCAL. Everywhere else (Docker) the site is a Node server.
    adapter: process.env.NETLIFY || process.env.NETLIFY_LOCAL ? netlify() : node({ out: 'build', precompress: true }),
    alias: {
      $components: 'src/lib/components',
      $stores: 'src/lib/stores',
      $services: 'src/lib/services'
    }
  }
};

export default config;
