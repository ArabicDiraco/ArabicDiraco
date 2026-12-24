import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  resolve: {
    alias: {
      $lib: path.resolve(__dirname, './src/lib'),
      $components: path.resolve(__dirname, './src/lib/components'),
      $stores: path.resolve(__dirname, './src/lib/stores'),
      $services: path.resolve(__dirname, './src/lib/services'),
      '$app/environment': path.resolve(__dirname, './tests/mocks/app-environment.ts')
    }
  },
  // vite.config.ts fills this in for the website.
  define: { __NETLIFY__: 'false' },
  test: {
    include: ['tests/unit/**/*.{test,spec}.ts'],
    environment: 'node',
    globals: true,
    setupFiles: ['./tests/setup.ts']
  }
});
