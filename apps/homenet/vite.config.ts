import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [sveltekit()],
  server: {
    port: 3005,
    allowedHosts: ['homenet.ae', 'www.homenet.ae', 'diraco.com', 'diraco.ae']
  }
});
