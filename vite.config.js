import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Клієнт лежить у папці client; запити /api під час розробки проксуються на Express (порт 3006)
export default defineConfig({
  root: 'client',
  plugins: [react()],
  build: { outDir: '../dist', emptyOutDir: true },
  server: { port: 5174, proxy: { '/api': 'http://localhost:3006' } },
})
