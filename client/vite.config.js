import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// During development the browser talks only to Vite (same origin).
// Vite proxies REST + WebSocket traffic to the Node/Socket.IO server on 3001.
// That keeps one origin in dev and in production (Express serves client/dist).
export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: false,
    allowedHosts: true,
    proxy: {
      '/socket.io': {
        target: 'http://127.0.0.1:3001',
        ws: true,
        changeOrigin: false,
      },
      '/api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: false,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
