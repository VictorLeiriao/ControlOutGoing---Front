import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC') },
  preview: {
    cors: false,
    proxy: {
      '/api/v1/': { target: 'http://127.0.0.1:5057', changeOrigin: true }
    }
  },
  server: {
    port: 5173,
    host: true
  }
})