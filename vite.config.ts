import { defineConfig } from 'vite'

// Development and preview share one local port. Never fall back to a second one.
const localServer = { host: '127.0.0.1', port: 5173, strictPort: true }

export default defineConfig({
  server: localServer,
  preview: localServer
})
