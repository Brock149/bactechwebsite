import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Built assets land in /dtt on the BacTech static site (bactech.online/dtt).
export default defineConfig({
  plugins: [react()],
  base: '/dtt/',
  build: {
    outDir: '../dtt',
    emptyOutDir: true,
  },
  server: {
    port: 5173,
  },
})
