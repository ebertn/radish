import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  root: 'web',
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    allowedHosts: true,
    proxy: { '/api': `http://localhost:${process.env.API_PORT ?? 8787}` },
  },
  build: { outDir: '../dist', emptyOutDir: true },
  // The browser-planning dev server runs beside the default one, so it keeps its own dependency cache.
  cacheDir: process.env.VITE_PLAN_IN_BROWSER === '1' ? '../node_modules/.vite-plan-in-browser' : undefined,
  // Serve dev as one bundle instead of ~40 separate modules: unbundled, each import level costs a network
  // round trip, which over a remote dev portal was most of the load time. Dev-server only; builds are unchanged.
  experimental: { bundledDev: true },
})
