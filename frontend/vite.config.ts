import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Dev server proxies API + websocket to the backend, so the frontend can be
// developed on :5173 while the backend runs on :8000.
export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:8000', changeOrigin: true },
      '/ws': { target: 'ws://localhost:8000', ws: true },
    },
  },
  build: { outDir: 'dist' },
})
