import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In dev, Vite proxies API + WebSocket traffic to the Node server,
// so the browser only ever talks to one origin (same as production).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3001',
      '/socket.io': { target: 'http://localhost:3001', ws: true },
    },
  },
});
