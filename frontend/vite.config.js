import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,      // Portu 5173'e sabitler
    strictPort: true // Eğer 5173 doluysa hata verir (Böylece arkada açık kalan projeyi kapatabilirsin)
  }
})