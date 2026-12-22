import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [sveltekit()],
  server: {
    port: 3000,
    allowedHosts: ['diraco.com', 'www.diraco.com', 'diraco.ae', 'www.diraco.ae', 'homenet.ae', 'www.homenet.ae']
  }
});


