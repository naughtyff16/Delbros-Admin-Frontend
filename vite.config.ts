import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const toPort = (v: string | undefined, fallback: number) => (v && /^\d+$/.test(v) ? Number(v) : fallback);

// Everything is bundled and served from our own origin — no CDN (docs/02 §7).
export default defineConfig(({ mode }) => {
  // .env, .env.[mode] and the shell (the shell wins). Only VITE_* reach the browser; the rest here is dev-server / build only.
  const env = loadEnv(mode, '.', '');
  return {
    plugins: [react(), tailwindcss()],
    // /api → the staff backend (Staff_Portal_Backend, port 4100) in development — API_TARGET in .env.
    server: { port: toPort(env.DEV_PORT, 5173), proxy: { '/api': { target: env.API_TARGET || 'http://localhost:4100', changeOrigin: false } } },
    preview: { port: toPort(env.PREVIEW_PORT, 4173) },
    build: {
      target: 'es2022',
      sourcemap: env.SOURCEMAP === 'true', // off for public hosting (don't ship source); opt in with SOURCEMAP=true
      assetsInlineLimit: 0,
      rollupOptions: {
        output: {
          manualChunks: { react: ['react', 'react-dom', 'react-router'], charts: ['recharts'], query: ['@tanstack/react-query', '@tanstack/react-table'] },
        },
      },
    },
  };
});
