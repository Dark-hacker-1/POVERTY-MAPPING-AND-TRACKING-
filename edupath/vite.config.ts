import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 3000,
    // `host: true` lets a container or remote sandbox reach the dev server;
    // the Worker stays on 8787 and is proxied so the app keeps one origin.
    host: true,
    // Sandbox / tunnel previews serve the dev server from a generated hostname.
    allowedHosts: ['.e2b.app', '.vercel.app', '.netlify.app', 'localhost'],
    proxy: { '/api': 'http://127.0.0.1:8787' },
  },
  build: {
    // Heavy views are lazy-loaded in App.tsx; this only splits vendor code.
    chunkSizeWarningLimit: 700,
  },
});
