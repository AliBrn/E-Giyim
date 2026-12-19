import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const PUBLIC = fileURLToPath(new URL('./public', import.meta.url))
const ONBELLEK = 'public, max-age=86400' // ürün resimleri 1 gün tarayıcıda kalır (yeniledikten sonra Ctrl+F5)
const TIP = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.csv': 'text/csv; charset=utf-8',
}

// Geliştirme modu: Vite'ın kendi dosya sunucusuna önbellek başlığı ekler
function gelistirmeOnbellegi(req, res, next) {
  if (req.url && req.url.startsWith('/clean_dataset/')) {
    const ayarla = res.setHeader.bind(res)
    res.setHeader = (ad, deger) => ayarla(ad, String(ad).toLowerCase() === 'cache-control' ? ONBELLEK : deger)
    res.setHeader('Cache-Control', ONBELLEK)
  }
  next()
}

// Derlenmiş mod: public klasörü (19 bin resim) dist'e KOPYALANMAZ, olduğu yerden sunulur
function publicSun(req, res, next) {
  let yol
  try { yol = decodeURIComponent((req.url || '').split('?')[0]) } catch { return next() }
  if (yol === '/' || !path.extname(yol)) return next()
  const dosya = path.join(PUBLIC, yol)
  if (!dosya.startsWith(PUBLIC)) return next()
  fs.stat(dosya, (hata, bilgi) => {
    if (hata || !bilgi.isFile()) return next()
    res.setHeader('Content-Type', TIP[path.extname(dosya).toLowerCase()] || 'application/octet-stream')
    res.setHeader('Content-Length', bilgi.size)
    res.setHeader('Cache-Control', ONBELLEK)
    fs.createReadStream(dosya).pipe(res)
  })
}

const resimSunucu = {
  name: 'resim-sunucu',
  configureServer(server) { server.middlewares.use(gelistirmeOnbellegi) },
  configurePreviewServer(server) { server.middlewares.use(publicSun) },
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), resimSunucu],
  build: { copyPublicDir: false },
  server: {
    port: 5173,      // Portu 5173'e sabitler
    strictPort: true // Eğer 5173 doluysa hata verir (Böylece arkada açık kalan projeyi kapatabilirsin)
  },
  preview: { port: 5173, strictPort: true }, // derlenmiş mod da aynı adreste açılır (backend CORS izni için)
})
