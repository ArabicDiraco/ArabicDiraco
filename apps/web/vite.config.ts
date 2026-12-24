import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [sveltekit()],
  // The same question as in svelte.config.js: is this version made for Netlify?
  define: { __NETLIFY__: JSON.stringify(!!(process.env.NETLIFY || process.env.NETLIFY_LOCAL)) },
  server: {
    port: 3000,
    allowedHosts: ['diraco.com', 'www.diraco.com', 'diraco.ae', 'www.diraco.ae', 'homenet.ae', 'www.homenet.ae']
  }
});
