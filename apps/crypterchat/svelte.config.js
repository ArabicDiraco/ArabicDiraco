import adapter from '@sveltejs/adapter-node';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
  preprocess: vitePreprocess(),
  kit: {
    adapter: adapter({
      out: 'build',
      precompress: true
    }),
    csp: {
      directives: {
        'default-src': ['self'],
        'script-src': ['self'],
        'style-src': ['self', 'unsafe-inline', 'https://fonts.googleapis.com'],
        'font-src': ['self', 'data:', 'https://fonts.gstatic.com', 'https://fonts.reown.com'],
        'img-src': ['self', 'data:', 'blob:', 'https:'],
        'media-src': ['self', 'blob:', 'https:'],
        'connect-src': [
          'self',
          'https://*.walletconnect.org',
          'https://*.walletconnect.com',
          'wss://*.walletconnect.org',
          'wss://*.walletconnect.com',
          'https://*.web3modal.org',
          'https://*.web3modal.com',
          'https://*.reown.com',
          'https://blocks.prysel.com',
          'https://cloudflare-eth.com'
        ],
        'frame-src': [
          'self',
          'https://verify.walletconnect.org',
          'https://verify.walletconnect.com',
          'https://secure.walletconnect.org',
          'https://secure.walletconnect.com'
        ],
        'object-src': ['none'],
        'base-uri': ['self'],
        'form-action': ['self'],
        'frame-ancestors': ['self']
      }
    }
  }
};

export default config;
