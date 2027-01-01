import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC') },
  build: {
    rollupOptions: {
      output: {
        assetFileNames(asset) {
          const stem=asset.name?.split('/').pop()
          const names:Record<string,string>={
            'pdf.min.mjs':'pdf-reader','pdf.worker.min.mjs':'pdf-worker',
            'worker.min.js':'ocr-worker','tesseract-core-lstm.wasm.js':'ocr-core'
          }
          if(stem==='por.traineddata.gz')return 'assets/ocr-lang-[hash].traineddata.gz'
          if(stem&&names[stem])return 'assets/'+names[stem]+'-[hash].js'
          return 'assets/[name]-[hash][extname]'
        }
      }
    }
  },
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