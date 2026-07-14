import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

const base = process.env.AGENT_COMPOSE_BASE || '/';
const devBackend = process.env.AGENT_COMPOSE_DEV_BACKEND_URL || 'http://127.0.0.1:7410';

export default defineConfig({
  base,
  plugins: [svelte()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  server: {
    host: '127.0.0.1',
    port: 5174,
    // Dev-only: forward Connect/gRPC-web RPC and plain HTTP endpoints to the
    // local backend (`go run ./cmd/agent-compose`, :7410) so hot-reload has real data.
    // Does not affect the production build — RPC baseUrl stays same-origin there.
    proxy: {
      '/agentcompose.v1.': { target: devBackend, changeOrigin: true },
      '/agentcompose.v2.': { target: devBackend, changeOrigin: true },
      '/health.v1.': { target: devBackend, changeOrigin: true },
      '/api': { target: devBackend, changeOrigin: true },
    },
  },
});
