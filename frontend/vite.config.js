import { defineConfig } from 'vite';
import { showcase } from '../backend/src/config/hosting.js';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // Only the flag is embedded in the client bundle. The API checks the database role.
  define: { __INVOICEHUB_SHOWCASE__: JSON.stringify(showcase()) },
  plugins: [react(), tailwindcss()],
  css: { postcss: { plugins: [] } },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5000',
        changeOrigin: true,
      },
    },
  },
});
