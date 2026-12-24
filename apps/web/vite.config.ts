import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig, type Plugin } from 'vite';

/**
 * Scripts of a few hundred letters go together: a page asked for more than forty of them.
 * Only for the browser. On the server every page file must keep exactly its own exports.
 */
const smallScriptsTogether: Plugin = {
  name: 'small-scripts-together',
  config: {
    order: 'post',
    handler: (config) => (config.build?.ssr ? undefined : { build: { rollupOptions: { output: { experimentalMinChunkSize: 5_000 } } } })
  }
};

export default defineConfig({
  plugins: [sveltekit(), smallScriptsTogether],
  // The same question as in svelte.config.js: is this version made for Netlify?
  define: { __NETLIFY__: JSON.stringify(!!(process.env.NETLIFY || process.env.NETLIFY_LOCAL)) },
  server: {
    port: 3000,
    allowedHosts: ['diraco.com', 'www.diraco.com', 'diraco.ae', 'www.diraco.ae', 'homenet.ae', 'www.homenet.ae']
  }
});
