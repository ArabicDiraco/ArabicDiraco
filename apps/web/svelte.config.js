import node from '@sveltejs/adapter-node';
import netlify from '@sveltejs/adapter-netlify';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

// Netlify sets NETLIFY while it builds, its command line tool NETLIFY_LOCAL. Everywhere else (Docker) the site is a Node server.
const forNetlify = !!(process.env.NETLIFY || process.env.NETLIFY_LOCAL);

/** @type {import('@sveltejs/kit').Config} */
const config = {
  preprocess: vitePreprocess(),
  kit: {
    adapter: forNetlify ? netlify() : node({ out: 'build', precompress: true }),
    // Small style files go along with the page, so the first view waits for one file instead of ten.
    inlineStyleThreshold: 5000,
    /**
     * What a page may load, for the browser to enforce: scripts only from this website, so that a script someone smuggles
     * into a text does nothing. Pictures, sound and embedded players come from many publishers, always over https.
     */
    csp: {
      mode: 'auto',
      directives: {
        'default-src': ['self'],
        // The last one is what Svelte writes on pictures (`onerror="this.__e=event"`), so that an early error isn't lost.
        'script-src': ['self', 'unsafe-hashes', 'sha256-7dQwUgLau1NFCCGjfn9FsYptB6ZtWxJin6VohGIu20I='],
        'style-src': ['self', 'unsafe-inline'],
        'img-src': ['self', 'https:', 'data:', 'blob:'],
        'media-src': ['self', 'https:', 'blob:'],
        'font-src': ['self'],
        // The API of a developer runs on their own computer.
        'connect-src': ['self', 'https:', 'wss:', ...(forNetlify ? [] : ['http://localhost:*', 'ws://localhost:*'])],
        'frame-src': ['https:'],
        'object-src': ['none'],
        'base-uri': ['self'],
        'frame-ancestors': ['self']
      }
    },
    alias: {
      $components: 'src/lib/components',
      $stores: 'src/lib/stores',
      $services: 'src/lib/services'
    }
  }
};

export default config;
